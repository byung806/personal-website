'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ComponentType, type KeyboardEvent, type MouseEvent, type PointerEvent, type ReactNode, type CSSProperties } from 'react';
import { AnimatePresence, MotionConfig, animate, motion, useMotionValue, useReducedMotion, useSpring, type AnimationPlaybackControls } from 'framer-motion';
import Launchpad from '@/components/launchpad/launchpad';
import { Fleet, useFleet } from '@/components/launchpad/ships';
import Guestbook from '@/components/guestbook/guestbook';
import AsciiTree from '@/components/fun/ascii-tree';
import PaperTown from '@/components/fun/paper-town';
import DearAnyone from '@/components/letters/dear-anyone';
import NightSky from '@/components/launchpad/night-sky';
import { ChristmasIcon, GuestbookIcon, LaunchpadIcon, LettersIcon, PaperTownIcon, type IconProps } from '@/components/fun/play-icons';
import { encodeRocket, PAINTS, type RocketDesign } from '@/lib/rocket';

const NAMES = ['letters', 'christmas', 'guestbook', 'rockets', 'paper town'] as const;
const IDS = ['letters', 'christmas', 'wall', 'launchpad', 'papercraft'] as const;
const ICONS: ComponentType<IconProps>[] = [LettersIcon, ChristmasIcon, GuestbookIcon, LaunchpadIcon, PaperTownIcon];
const ROCKETS = IDS.indexOf('launchpad'), TOWN = IDS.indexOf('papercraft');
// The colour the opening circle floods the screen with: each experiment's own background.
const FLOOD = ['#ffffff', '#070b12', '#ffffff', '#0c0f24', '#cbbd96'];
// The room behind the shelf takes on the centred tile's colour.
const TINT = ['#b88f6b', '#2f5a48', '#d07a5e', '#5b4a8c', '#a89160'];
// Tiles off to the side lie scattered like stickers.
const SCATTER = [5, -4, 6, -6, 4];
const DOT_STYLES: CSSProperties[] = [
  { background: 'repeating-linear-gradient(35deg,#f8f2e7 0 5px,#c44f54 5px 7px,#f8f2e7 7px 12px,#3f65ae 12px 14px)' },
  { background: 'repeating-linear-gradient(-45deg,#d82433 0 5px,#fff4df 5px 8px,#168344 8px 13px,#fff4df 13px 16px)' },
  { background: 'conic-gradient(#ed6645 0 25%,#f5d94d 25% 50%,#8fc7a5 50% 75%,#c583b8 75%)' },
  { background: 'radial-gradient(circle at 45% 32%,#fff1ad 0 12%,#ffaf48 30%,#e85a3e 65%,#612b5a 100%)' },
  { background: 'linear-gradient(135deg,#e7b62e 0 34%,#5d8e9c 34% 58%,#b45a3c 58% 80%,#cbbd96 80%)' },
];

type Phase = 'growing' | 'open' | 'closing' | 'shrinking';
type Opening = { index: number; x: number; y: number; phase: Phase };
const FADE_MS = 450;
// The launchpad's height on the rockets page (its section: 920px on phones, a screen tall from sm up), so the one sky
// behind the page can hang the launchpad's milky way over exactly its hills.
const launchpadHeight = () => (window.innerWidth < 640 ? 920 : Math.max(window.innerHeight, 640));
const BOUNCE = { type: 'spring', stiffness: 260, damping: 15 } as const;

// A squircle (superellipse, n = 5) in the tile's own 0..1 box: smoother shoulders than a rounded square.
const SQUIRCLE = (() => {
  const n = 5, pts: string[] = [];
  for (let i = 0; i < 96; i++) {
    const a = (i / 96) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
    pts.push(`${(0.5 + 0.5 * Math.sign(c) * Math.abs(c) ** (2 / n)).toFixed(4)} ${(0.5 + 0.5 * Math.sign(s) * Math.abs(s) ** (2 / n)).toFixed(4)}`);
  }
  return `M${pts.join(' L')} Z`;
})();

function Tile({ index, active, pop, onOpen }: { index: number; active: boolean; pop: number; onOpen: (e: MouseEvent<HTMLButtonElement>) => void }) {
  const Icon = ICONS[index];
  const [hover, setHover] = useState(false);
  const mx = useMotionValue(0), my = useMotionValue(0);
  const px = useSpring(mx, { stiffness: 180, damping: 14 }), py = useSpring(my, { stiffness: 180, damping: 14 });
  const rotateX = useSpring(useMotionValue(0), { stiffness: 220, damping: 12 }), rotateY = useSpring(useMotionValue(0), { stiffness: 220, damping: 12 });
  const follow = (e: PointerEvent<HTMLButtonElement>) => {
    if (e.pointerType !== 'mouse') return;
    const box = e.currentTarget.getBoundingClientRect(), x = ((e.clientX - box.left) / box.width) * 2 - 1, y = ((e.clientY - box.top) / box.height) * 2 - 1;
    mx.set(x); my.set(y); rotateY.set(x * 9); rotateX.set(-y * 9);
  };
  const leave = () => { setHover(false); mx.set(0); my.set(0); rotateX.set(0); rotateY.set(0); };

  return (
    <motion.div
      data-play-card
      className="relative shrink-0 snap-center"
      style={{ width: 'var(--play-tile)', height: 'var(--play-tile)' }}
      animate={{ scale: active ? 1 : 0.74, rotate: active ? 0 : SCATTER[index], y: active ? 0 : 22 }}
      transition={BOUNCE}
    >
      {/* pop: a new key on every return from the experiment, so the tile springs back in */}
      <motion.div key={pop} className="h-full w-full" initial={{ scale: 0.6, rotate: -8 }} animate={{ scale: 1, rotate: 0 }} transition={{ ...BOUNCE, delay: pop ? 0 : 0.08 * index }}>
        <motion.button
          type="button"
          onClick={onOpen}
          onPointerMove={follow}
          onHoverStart={() => setHover(true)}
          onHoverEnd={leave}
          aria-label={active ? `Open ${NAMES[index]}` : `Show ${NAMES[index]}`}
          className="play-tile block h-full w-full cursor-pointer focus-visible:outline-none"
          style={{ rotateX, rotateY, transformPerspective: 700 }}
          whileHover={{ scale: 1.05, y: -6 }}
          whileTap={{ scale: 0.88, rotate: -3 }}
          transition={BOUNCE}
        >
          <div className="relative h-full w-full overflow-hidden [clip-path:url(#play-squircle)] [container-type:size]">
            <Icon hover={hover} px={px} py={py} />
            <span aria-hidden className="play-grain pointer-events-none absolute inset-0" />
          </div>
        </motion.button>
      </motion.div>
    </motion.div>
  );
}

/** A shelf of playful tiles; each one floods the screen with its colour and opens its experiment. */
export default function PlayPage() {
  const { ships, launch, justLaunchedId } = useFleet();
  const railRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const [opening, setOpening] = useState<Opening | null>(null);
  const [pops, setPops] = useState<number[]>(() => NAMES.map(() => 0));
  const [townWarm, setTownWarm] = useState(false);
  const reduce = useReducedMotion();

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
    const index = hash === 'sky' ? ROCKETS : IDS.indexOf(hash as typeof IDS[number]);   // #sky was the old rockets card
    goTo(index >= 0 ? index : IDS.indexOf('christmas'), true);
    // /letters (and a letter's "all letters" link) arrives as #letters: open the letters straight away, flooding from
    // the centre of the screen
    if (hash === 'letters') setOpening({ index, x: window.innerWidth / 2, y: window.innerHeight / 2, phase: 'growing' });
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

  // the paper town takes a while to fold up: start it as soon as its tile is centred
  useEffect(() => { if (active === TOWN) setTownWarm(true); }, [active]);

  const open = (index: number) => (e: MouseEvent<HTMLButtonElement>) => {
    if (index !== active) { goTo(index); return; }
    const box = e.currentTarget.getBoundingClientRect();
    // a keyboard "click" has no pointer position: grow from the tile's centre
    const x = e.detail ? e.clientX : box.left + box.width / 2, y = e.detail ? e.clientY : box.top + box.height / 2;
    setOpening({ index, x, y, phase: reduce ? 'open' : 'growing' });
  };
  const close = useCallback(() => setOpening((o) => (o && (o.phase === 'open' || o.phase === 'growing') ? { ...o, phase: reduce ? 'shrinking' : 'closing' } : o)), [reduce]);

  // fade the experiment out before the circle shrinks back into the tile
  useEffect(() => {
    if (opening?.phase !== 'closing') return;
    const t = setTimeout(() => setOpening((o) => (o ? { ...o, phase: 'shrinking' } : o)), FADE_MS);
    return () => clearTimeout(t);
  }, [opening?.phase]);
  useEffect(() => {
    if (!opening) return;
    const onKey = (e: globalThis.KeyboardEvent) => { if (e.key === 'Escape') close(); };
    // an experiment in an iframe (the paper town) has the keyboard: it posts its Escape up
    const onMessage = (e: MessageEvent) => { if (e.origin === window.location.origin && e.data?.papercraft === 'escape') close(); };
    window.addEventListener('keydown', onKey);
    window.addEventListener('message', onMessage);
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('message', onMessage); };
  }, [opening, close]);

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (opening || (e.target instanceof HTMLElement && e.target.closest('input, textarea, a'))) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      goTo(Math.max(0, Math.min(NAMES.length - 1, active + (e.key === 'ArrowRight' ? 1 : -1))));
    }
  };

  // The rockets page: the galaxy and its fleet on top, the launchpad below. It opens at the top and glides down to the
  // launchpad (a touch of the wheel or a finger takes over); a launch glides back up to watch the rocket join the sky.
  const rocketsRef = useRef<HTMLDivElement>(null);
  const glide = useRef<AnimationPlaybackControls | null>(null);
  const glideTo = useCallback((where: 'top' | 'bottom', delay = 0) => {
    const el = rocketsRef.current;
    if (!el) return;
    glide.current?.stop();
    const to = where === 'top' ? 0 : el.scrollHeight - el.clientHeight;
    // medium speed: about a screen a second and a half, never a jump
    glide.current = animate(el.scrollTop, to, {
      duration: reduce ? 0 : Math.min(3.2, Math.max(1.6, Math.abs(to - el.scrollTop) / 650)), delay, ease: [0.45, 0, 0.25, 1], onUpdate: (v) => { el.scrollTop = v; },
    });
  }, [reduce]);
  const rocketsShown = opening?.index === ROCKETS && opening.phase === 'open';
  useEffect(() => {
    if (!rocketsShown) return;
    glideTo('bottom', 0.45);
    const el = rocketsRef.current, takeOver = () => glide.current?.stop();
    el?.addEventListener('wheel', takeOver, { passive: true });
    el?.addEventListener('touchstart', takeOver, { passive: true });
    return () => { glide.current?.stop(); el?.removeEventListener('wheel', takeOver); el?.removeEventListener('touchstart', takeOver); };
  }, [rocketsShown, glideTo]);

  const onLaunch = (design: RocketDesign) => {
    launch('rocket', PAINTS[design.paint], encodeRocket(design));
    glideTo('top', 0.3);
  };

  const shown = (index: number) => opening?.index === index && opening.phase === 'open';
  const mounted = (index: number) => opening?.index === index && (opening.phase === 'open' || opening.phase === 'closing');
  const radius = opening ? Math.hypot(Math.max(opening.x, window.innerWidth - opening.x), Math.max(opening.y, window.innerHeight - opening.y)) + 8 : 0;

  const experience = (index: number): ReactNode => {
    switch (index) {
      case 0: return <DearAnyone />;
      case 1: return <AsciiTree className="h-full bg-[#070b12]" />;
      case 2: return <div className="px-7 pb-12 pt-16 text-black md:px-10"><Guestbook colorWall /></div>;
      case 3: return (
        <>
          {/* one canvas of sky behind the whole page: the fleet drifts in the top screen, stars in between, and the
              launchpad's hills stand at the bottom under their own milky way */}
          <div className="relative bg-[#0c0f24]">
            <NightSky galaxy="page" ground={launchpadHeight()} trail className="absolute inset-0 overflow-hidden" />
            <div className="relative h-[100svh]"><Fleet ships={ships} justLaunchedId={justLaunchedId} /></div>
            <div className="h-[55svh]" />
            <div className="relative sm:h-[max(100svh,640px)]"><Launchpad embedded sky={false} onLaunch={onLaunch} /></div>
          </div>
        </>
      );
      default: return null;
    }
  };

  return (
    <MotionConfig reducedMotion="user">
      <motion.main
        className="play-gallery relative flex min-h-[100svh] flex-col justify-center overflow-hidden pt-16 text-white"
        animate={{ backgroundColor: TINT[active] }}
        transition={{ duration: 0.6, ease: 'easeOut' }}
      >
        <h1 className="sr-only">Play</h1>
        <svg aria-hidden width="0" height="0" className="absolute">
          <defs><clipPath id="play-squircle" clipPathUnits="objectBoundingBox"><path d={SQUIRCLE} /></clipPath></defs>
        </svg>
        <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_60%_50%_at_50%_55%,rgba(255,255,255,0.22),transparent_75%)]" />

        <div ref={railRef} onKeyDown={onKeyDown} tabIndex={0} aria-label="Play experiments, scroll horizontally" className="play-card-rail scrollbar-hide relative flex snap-x snap-mandatory items-center gap-2 overflow-x-auto overscroll-x-contain py-14 md:gap-4">
          {NAMES.map((name, index) => <Tile key={name} index={index} active={active === index} pop={pops[index]} onOpen={open(index)} />)}
        </div>

        <nav aria-label="Choose experiment" className="relative flex items-center justify-center gap-4">
          {NAMES.map((name, index) => (
            <motion.button
              key={name}
              onClick={() => goTo(index)}
              aria-label={`Show ${name}`}
              aria-current={active === index ? 'true' : undefined}
              className="h-4 w-4 rounded-full shadow-[0_3px_8px_rgba(18,14,37,0.36)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
              style={DOT_STYLES[index]}
              animate={{ scale: active === index ? 1.7 : 1, opacity: active === index ? 1 : 0.7 }}
              whileHover={{ scale: active === index ? 1.85 : 1.35, rotate: 20 }}
              whileTap={{ scale: 0.8 }}
              transition={BOUNCE}
            />
          ))}
        </nav>

        <AnimatePresence>
          {opening && (
            <motion.div
              key="flood"
              aria-hidden
              className="pointer-events-none fixed inset-0 z-[100]"
              style={{ background: FLOOD[opening.index] }}
              initial={{ clipPath: `circle(0px at ${opening.x}px ${opening.y}px)` }}
              animate={{ clipPath: `circle(${opening.phase === 'shrinking' ? 0 : radius}px at ${opening.x}px ${opening.y}px)` }}
              transition={{ duration: reduce ? 0 : opening.phase === 'shrinking' ? 0.5 : 0.75, ease: [0.65, 0, 0.35, 1] }}
              onAnimationComplete={() => {
                if (opening.phase === 'shrinking') { const i = opening.index; setPops((p) => p.map((v, k) => (k === i ? v + 1 : v))); setOpening(null); }
                else if (opening.phase === 'growing') setOpening((o) => (o ? { ...o, phase: 'open' } : o));
              }}
            />
          )}
        </AnimatePresence>

        {/* the experiment itself, mounted once the flood has filled the screen */}
        {opening && opening.index !== TOWN && mounted(opening.index) && (
          <motion.div
            key={opening.index}
            ref={opening.index === ROCKETS ? rocketsRef : undefined}
            role="dialog"
            aria-modal
            aria-label={NAMES[opening.index]}
            className="fixed inset-0 z-[110] overflow-y-auto overflow-x-hidden"
            style={{ background: FLOOD[opening.index] }}
            initial={{ opacity: 0 }}
            animate={{ opacity: shown(opening.index) ? 1 : 0 }}
            transition={{ duration: FADE_MS / 1000 }}
          >
            {experience(opening.index)}
          </motion.div>
        )}
        {/* the paper town stays mounted once warm (it takes a while to build), out of sight until opened */}
        {townWarm && (
          <motion.div
            role="dialog"
            aria-modal
            aria-label="paper town"
            aria-hidden={!mounted(TOWN)}
            className="fixed inset-0 z-[110]"
            style={{ visibility: mounted(TOWN) ? 'visible' : 'hidden' }}
            initial={{ opacity: 0 }}
            animate={{ opacity: shown(TOWN) ? 1 : 0 }}
            transition={{ duration: FADE_MS / 1000 }}
          >
            <PaperTown wake={active === TOWN || opening?.index === TOWN} live={shown(TOWN)} />
          </motion.div>
        )}

        <AnimatePresence>
          {opening && opening.phase === 'open' && (
            <motion.button
              type="button"
              onClick={close}
              aria-label="Close"
              className="fixed right-4 top-4 z-[120] grid h-12 w-12 place-items-center rounded-full bg-black/35 text-2xl leading-none text-white backdrop-blur-sm md:right-6 md:top-6"
              initial={{ scale: 0, rotate: -90 }}
              animate={{ scale: 1, rotate: 0 }}
              exit={{ scale: 0, rotate: 90 }}
              whileHover={{ scale: 1.15, rotate: 90 }}
              whileTap={{ scale: 0.85 }}
              transition={BOUNCE}
            >
              ×
            </motion.button>
          )}
        </AnimatePresence>
      </motion.main>
    </MotionConfig>
  );
}
