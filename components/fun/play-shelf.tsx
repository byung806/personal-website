'use client';

import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, type ComponentType, type MouseEvent, type PointerEvent, type ReactNode } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { AnimatePresence, MotionConfig, motion, useMotionValue, useReducedMotion, useSpring } from 'framer-motion';
import GlobeShelf from '@/components/globes/globe-shelf';
import { ChristmasIcon, PomodoroIcon, GuestbookIcon, LaunchpadIcon, LettersIcon, LightIcon, PaperTownIcon, type IconProps } from '@/components/fun/play-icons';

const NAMES = ['letters', 'christmas', 'guestbook', 'rockets', 'paper town', 'pomodoro', 'light'] as const;
// Each experiment lives at /play/<slug>; IDS are the old #hashes, still honoured.
const SLUGS = ['letters', 'tree', 'guestbook', 'rockets', 'town', 'pomodoro', 'light'] as const;
const IDS = ['letters', 'christmas', 'wall', 'launchpad', 'papercraft', 'pomodoro', 'light'] as const;
const ICONS: ComponentType<IconProps>[] = [LettersIcon, ChristmasIcon, GuestbookIcon, LaunchpadIcon, PaperTownIcon, PomodoroIcon, LightIcon];
const ROCKETS = IDS.indexOf('launchpad');
// The colour the opening circle floods the screen with: each experiment's own background.
const FLOOD = ['#ffffff', '#070b12', '#ffffff', '#0c0f24', '#cbbd96', '#0c0505', '#000000'];
// The room behind the shelf takes on the centred tile's colour.
const TINT = ['#b88f6b', '#2f5a48', '#d07a5e', '#5b4a8c', '#a89160', '#7a3029', '#4c5058'];
// Tiles off to the side lie scattered like stickers.
const SCATTER = [5, -4, 6, -6, 4, -5, 6];
// The chosen tile's marker: a chunky six-armed asterisk with rounded ends (the others are plain dots).
const ASTERISK = [0, 60, 120].map((deg) => {
  const r = (deg * Math.PI) / 180, x = Math.sin(r) * 8, y = Math.cos(r) * 8;
  return `M${(12 - x).toFixed(2)} ${(12 - y).toFixed(2)}L${(12 + x).toFixed(2)} ${(12 + y).toFixed(2)}`;
}).join('');

type Phase = 'growing' | 'open' | 'closing' | 'shrinking';
type Opening = { index: number; x: number; y: number; phase: Phase };
const FADE_MS = 450;
const BOUNCE = { type: 'spring', stiffness: 260, damping: 15 } as const;

// Whether the open experiment is fully shown (the flood has filled the screen and it has faded in).
const PlayShown = createContext(false);
export const usePlayShown = () => useContext(PlayShown);

// A squircle (superellipse, n = 5) in the tile's own 0..1 box: smoother shoulders than a rounded square.
const SQUIRCLE = (() => {
  const n = 5, pts: string[] = [];
  for (let i = 0; i < 96; i++) {
    const a = (i / 96) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
    pts.push(`${(0.5 + 0.5 * Math.sign(c) * Math.abs(c) ** (2 / n)).toFixed(4)} ${(0.5 + 0.5 * Math.sign(s) * Math.abs(s) ** (2 / n)).toFixed(4)}`);
  }
  return `M${pts.join(' L')} Z`;
})();

function Tile({ index, active, pop, asleep, onOpen }: { index: number; active: boolean; pop: number; asleep: boolean; onOpen: (e: MouseEvent<HTMLButtonElement>) => void }) {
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
            {/* asleep: an experiment covers the shelf, so its little loops stop (they share the experiment's thread) */}
            {!asleep && <Icon hover={hover} px={px} py={py} />}
            <span aria-hidden className="play-grain pointer-events-none absolute inset-0" />
          </div>
        </motion.button>
      </motion.div>
    </motion.div>
  );
}

/**
 * A shelf of playful tiles; each one floods the screen with its colour and opens its experiment, which is its own
 * route (/play/letters, ...): only the one you open is loaded. The shelf is /play's layout, so it stays put while the
 * route changes underneath the circle.
 */
export default function PlayShelf({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const routeIndex = SLUGS.indexOf(pathname.split('/')[2] as typeof SLUGS[number]);
  const railRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState<number>(routeIndex >= 0 ? routeIndex : IDS.indexOf('christmas'));
  // Snow globes when the browser can draw them quickly; the flat tiles are the fallback
  const [look, setLook] = useState<'waiting' | 'globes' | 'tiles'>('waiting');
  const [opening, setOpening] = useState<Opening | null>(null);
  const [pops, setPops] = useState<number[]>(() => NAMES.map(() => 0));
  const reduce = useReducedMotion();
  // Arriving straight at an experiment: the globes wait until you leave it, so they don't slow it down
  const [shelf, setShelf] = useState(routeIndex < 0);
  useEffect(() => { if (routeIndex < 0 || opening?.phase === 'closing') setShelf(true); }, [routeIndex, opening?.phase]);
  useEffect(() => { if (reduce) setLook('tiles'); }, [reduce]);

  const goTo = useCallback((index: number, initial = false) => {
    setActive(index);
    const rail = railRef.current;
    const card = rail?.querySelectorAll<HTMLElement>('[data-play-card]')[index];
    if (!rail || !card) return;
    const left = card.offsetLeft - rail.offsetLeft - (rail.clientWidth - card.clientWidth) / 2;
    rail.scrollTo({ left, behavior: initial || window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }, []);

  // the rail starts on the opened experiment's tile (so the circle shrinks back into it), else christmas; the old
  // #hash links move to their routes
  useLayoutEffect(() => {
    const hash = window.location.hash.slice(1);
    const old = hash === 'sky' ? ROCKETS : IDS.indexOf(hash as typeof IDS[number]);
    goTo(routeIndex >= 0 ? routeIndex : old >= 0 ? old : IDS.indexOf('christmas'), true);
    if (routeIndex < 0 && old >= 0) router.replace(`/play/${SLUGS[old]}`, { scroll: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // the route leads: arriving at /play/<slug> (a link, a reload, forward) floods from the centre unless a tile click
  // already started the circle; leaving it (back) fades and shrinks the circle home
  useEffect(() => {
    if (routeIndex >= 0) {
      setOpening((o) => (o?.index === routeIndex ? o : { index: routeIndex, x: window.innerWidth / 2, y: window.innerHeight / 2, phase: reduce ? 'open' : 'growing' }));
      goTo(routeIndex, true);
    } else setOpening((o) => (o && (o.phase === 'open' || o.phase === 'growing') ? { ...o, phase: reduce ? 'shrinking' : 'closing' } : o));
  }, [routeIndex, reduce, goTo]);

  useEffect(() => {
    const rail = railRef.current;
    if (!rail || look !== 'tiles') return;
    goTo(active, true);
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
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the tiles take over
  }, [look]);

  const enter = (index: number, x: number, y: number) => {
    if (opening) return;
    setOpening({ index, x, y, phase: reduce ? 'open' : 'growing' });
    router.push(`/play/${SLUGS[index]}`, { scroll: false });
  };
  const open = (index: number) => (e: MouseEvent<HTMLButtonElement>) => {
    if (index !== active) { goTo(index); return; }
    const box = e.currentTarget.getBoundingClientRect();
    // a keyboard "click" has no pointer position: grow from the tile's centre
    const x = e.detail ? e.clientX : box.left + box.width / 2, y = e.detail ? e.clientY : box.top + box.height / 2;
    enter(index, x, y);
  };
  const close = useCallback(() => setOpening((o) => (o && (o.phase === 'open' || o.phase === 'growing') ? { ...o, phase: reduce ? 'shrinking' : 'closing' } : o)), [reduce]);

  // fade the experiment out before the circle shrinks back into the tile
  // the circle is on its way home: the route goes back to /play (already there after a back button)
  useEffect(() => { if (opening?.phase === 'shrinking' && window.location.pathname !== '/play') router.push('/play', { scroll: false }); }, [opening?.phase, router]);
  useEffect(() => {
    if (opening?.phase !== 'closing') return;
    const t = setTimeout(() => setOpening((o) => (o ? { ...o, phase: 'shrinking' } : o)), FADE_MS);
    return () => clearTimeout(t);
  }, [opening?.phase]);
  useEffect(() => {
    if (!opening) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    // an experiment in an iframe (the paper town) has the keyboard: it posts its Escape up
    const onMessage = (e: MessageEvent) => { if (e.origin === window.location.origin && e.data?.papercraft === 'escape') close(); };
    window.addEventListener('keydown', onKey);
    window.addEventListener('message', onMessage);
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('message', onMessage); };
  }, [opening, close]);

  const onKeyDown = (e: KeyboardEvent) => {
    if (opening || (e.target instanceof HTMLElement && e.target.closest('input, textarea, a'))) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      goTo(Math.max(0, Math.min(NAMES.length - 1, active + (e.key === 'ArrowRight' ? 1 : -1))));
    }
  };


  // on the window: the globes are a canvas, so nothing in the shelf has focus after a click
  const keys = useRef(onKeyDown);
  keys.current = onKeyDown;
  useEffect(() => {
    const listen = (e: KeyboardEvent) => keys.current(e);
    window.addEventListener('keydown', listen);
    return () => window.removeEventListener('keydown', listen);
  }, []);

  const shown = (index: number) => opening?.index === index && opening.phase === 'open';
  const mounted = (index: number) => opening?.index === index && (opening.phase === 'open' || opening.phase === 'closing');
  const radius = opening ? Math.hypot(Math.max(opening.x, window.innerWidth - opening.x), Math.max(opening.y, window.innerHeight - opening.y)) + 8 : 0;

  return (
    <MotionConfig reducedMotion="user">
      <motion.main
        className="play-gallery relative flex min-h-[100svh] flex-col justify-center overflow-hidden text-white"
        animate={{ backgroundColor: TINT[active] }}
        transition={{ duration: 0.6, ease: 'easeOut' }}
      >
        <h1 className="sr-only">Play</h1>
        <svg aria-hidden width="0" height="0" className="absolute">
          <defs><clipPath id="play-squircle" clipPathUnits="objectBoundingBox"><path d={SQUIRCLE} /></clipPath></defs>
        </svg>
        <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_60%_50%_at_50%_55%,rgba(255,255,255,0.22),transparent_75%)]" />

        {shelf && look !== 'tiles' && (
          <GlobeShelf
            names={NAMES}
            active={active}
            inside={!!opening && opening.phase !== 'shrinking'}
            asleep={opening?.phase === 'open'}
            onShow={setActive}
            onOpen={enter}
            onReady={() => setLook('globes')}
            onFail={() => setLook('tiles')}
          />
        )}
        {look === 'tiles' && <div ref={railRef} tabIndex={0} aria-label="Play experiments, scroll horizontally" className="play-card-rail scrollbar-hide relative flex snap-x snap-mandatory items-center gap-2 overflow-x-auto overscroll-x-contain py-14 md:gap-4">
          {NAMES.map((name, index) => <Tile key={name} index={index} active={active === index} pop={pops[index]} asleep={opening?.phase === 'open'} onOpen={open(index)} />)}
        </div>}

        <nav aria-label="Choose experiment" className="absolute inset-x-0 bottom-[max(1.5rem,6svh)] flex items-center justify-center gap-1">
          {NAMES.map((name, index) => {
            const on = active === index;
            return (
              <motion.button
                key={name}
                onClick={() => goTo(index)}
                aria-label={`Show ${name}`}
                aria-current={on ? 'true' : undefined}
                className="relative grid h-7 w-7 place-items-center rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"
                whileHover="hover"
                whileTap={{ scale: 0.8 }}
              >
                <motion.span
                  className="absolute h-2 w-2 rounded-full bg-white"
                  animate={{ scale: on ? 0 : 1, opacity: on ? 0 : 0.55 }}
                  variants={{ hover: { scale: on ? 0 : 1.5, opacity: on ? 0 : 0.9 } }}
                  transition={BOUNCE}
                />
                <motion.svg
                  viewBox="0 0 24 24"
                  className="absolute h-6 w-6 drop-shadow-[0_2px_4px_rgba(18,14,37,0.3)]"
                  initial={false}
                  animate={{ scale: on ? 1 : 0, rotate: on ? 0 : -120, opacity: on ? 1 : 0 }}
                  variants={{ hover: { rotate: on ? 60 : -120 } }}
                  transition={BOUNCE}
                >
                  <path d={ASTERISK} stroke="white" strokeWidth={4.2} strokeLinecap="round" fill="none" />
                </motion.svg>
              </motion.button>
            );
          })}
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

        {/* the experiment itself (this route's page), mounted once the flood has filled the screen */}
        {opening && mounted(opening.index) && (
          <motion.div
            key={opening.index}
            role="dialog"
            aria-modal
            aria-label={NAMES[opening.index]}
            className="fixed inset-0 z-[110] overflow-y-auto overflow-x-hidden"
            style={{ background: FLOOD[opening.index] }}
            initial={{ opacity: 0 }}
            animate={{ opacity: shown(opening.index) ? 1 : 0 }}
            transition={{ duration: FADE_MS / 1000 }}
          >
            <PlayShown.Provider value={shown(opening.index)}>{routeIndex === opening.index && children}</PlayShown.Provider>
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
