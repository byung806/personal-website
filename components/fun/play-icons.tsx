'use client';

import Image from 'next/image';
import { Silkscreen } from 'next/font/google';
import { useEffect, useRef, useState } from 'react';
import { motion, useAnimationFrame, useTransform, type MotionValue } from 'framer-motion';
import type * as React from 'react';
import type { CSSProperties, ReactNode } from 'react';
import GlassText from '@/components/fun/glass-text';

/**
 * The /play tiles: one small, living picture per experiment (more than an app icon, far less than the experiment).
 * Each gets `hover` (the pointer is on the tile) and `px` / `py` (where, -1..1, sprung) for parallax: deeper layers
 * move more. Drawn on a 100 x 100 box.
 */
export type IconProps = { hover: boolean; px: MotionValue<number>; py: MotionValue<number> };

const silkscreen = Silkscreen({ subsets: ['latin'], weight: '400' });
const bouncy = { type: 'spring', stiffness: 320, damping: 13 } as const;
const loop = (duration: number, delay = 0) => ({ duration, delay, repeat: Infinity, ease: 'easeInOut' as const });
function useDepth(px: MotionValue<number>, py: MotionValue<number>, depth: number) {
  return { x: useTransform(px, (v) => v * depth), y: useTransform(py, (v) => v * depth) };
}
const svg = 'absolute inset-0 h-full w-full overflow-visible';
type LayerProps = Omit<React.ComponentProps<typeof motion.div>, 'children'> & { children: ReactNode; ox?: number; oy?: number };
/** A full-tile layer drawn on the 100 x 100 box; (ox, oy) is its transform origin in those units. */
function Layer({ children, ox = 50, oy = 50, style, className = '', ...rest }: LayerProps) {
  return (
    <motion.div className={`pointer-events-none absolute inset-0 ${className}`} style={{ originX: ox / 100, originY: oy / 100, ...style }} {...rest}>
      <svg viewBox="0 0 100 100" className={svg}>{children}</svg>
    </motion.div>
  );
}

// stars that twinkle on their own clocks
const STARS = [[12, 14, 1.1], [28, 8, 0.7], [44, 18, 0.9], [70, 10, 1.2], [86, 22, 0.8], [92, 44, 0.7], [8, 40, 0.8], [20, 62, 1], [78, 62, 0.7], [60, 30, 0.6], [36, 40, 0.6], [52, 8, 0.8], [88, 84, 0.9], [14, 86, 0.7]];
function Stars({ fast }: { fast: boolean }) {
  return <>{STARS.map(([x, y, r], i) => (
    <motion.circle key={i} cx={x} cy={y} r={r} fill={i % 4 === 0 ? '#ffd6ee' : '#fff8e6'}
      animate={{ opacity: [0.25, 1, 0.25], scale: [0.8, 1.25, 0.8] }} transition={loop(fast ? 0.7 : 2.2 + (i % 5) * 0.4, i * 0.17)}
      style={{ transformBox: 'fill-box', transformOrigin: 'center' }} />
  ))}</>;
}

function Rocket({ flame }: { flame: boolean }) {
  return (
    <g>
      <motion.path d="M-4 15 Q0 30 4 15 Z" fill="#ffb347" animate={{ scaleY: flame ? [1.4, 2.1, 1.4] : [0.8, 1.15, 0.8] }} transition={loop(0.18)} style={{ transformBox: 'fill-box', transformOrigin: 'top' }} />
      <path d="M-2.5 15 Q0 24 2.5 15 Z" fill="#fff1b8" />
      <path d="M-6 6 L-12 17 L-5 14 Z M6 6 L12 17 L5 14 Z" fill="#e2574c" stroke="#5a2430" strokeWidth="0.9" strokeLinejoin="round" />
      <path d="M0 -18 C8 -10 8 6 5 15 L-5 15 C-8 6 -8 -10 0 -18 Z" fill="#f6ead6" stroke="#5a2430" strokeWidth="1.1" />
      <path d="M0 -18 C4 -14 5.5 -10 6 -7 L-6 -7 C-5.5 -10 -4 -14 0 -18 Z" fill="#e2574c" />
      <circle cx="0" cy="1" r="3.4" fill="#7fd3d0" stroke="#5a2430" strokeWidth="1" />
      <circle cx="-1" cy="0" r="1" fill="#fff" />
    </g>
  );
}

// The letters board in miniature: big green pixel "DEAR ANYONE AT ALL" with real letter photos dropped on top. The
// prints bob on their own clocks (inner layers that never change); hover only moves their outer layer, so nothing
// restarts: the prints scatter outward and the pixel letters hop in a wave.
const PRINTS = [
  { src: '/letters/future-self.jpeg', left: 5, top: 3, w: 23, tilt: -9, out: { x: '-22%', y: '-16%', rotate: -20 }, color: true },
  { src: '/letters/soupcan.jpeg', left: 75, top: 5, w: 19, tilt: 11, out: { x: '24%', y: '-20%', rotate: 24 }, color: false },
  { src: '/letters/robot.jpg', left: 71, top: 66, w: 23, tilt: 7, out: { x: '20%', y: '16%', rotate: 18 }, color: true },
  { src: '/letters/cookies.jpeg', left: 7, top: 71, w: 19, tilt: -6, out: { x: '-24%', y: '18%', rotate: -16 }, color: false },
];
const DEAR = ['DEAR', 'ANYONE', 'AT ALL'];
export function LettersIcon({ hover, px, py }: IconProps) {
  const back = useDepth(px, py, 2), front = useDepth(px, py, 7);
  let n = 0;
  return (
    <div className="absolute inset-0 bg-white">
      <motion.div className={`${silkscreen.className} absolute inset-0 flex flex-col items-center justify-center leading-[0.86] text-[#81cc3e]`} style={{ fontSize: '15.5cqw', ...back }}>
        {DEAR.map((word) => (
          <span key={word} className="block whitespace-pre">
            {word.split('').map((ch) => {
              const k = n++;
              return <motion.span key={k} className="inline-block" animate={{ y: hover ? ['0%', '-22%', '0%'] : '0%' }} transition={{ duration: 0.45, delay: hover ? k * 0.035 : 0, ease: 'easeOut' }}>{ch}</motion.span>;
            })}
          </span>
        ))}
      </motion.div>
      <motion.div className="absolute inset-0" style={front}>
        {PRINTS.map((p, i) => (
          <motion.div key={p.src} className="absolute" style={{ left: `${p.left}%`, top: `${p.top}%`, width: `${p.w}%` }}
            animate={hover ? p.out : { x: '0%', y: '0%', rotate: 0 }} transition={{ ...bouncy, delay: hover ? i * 0.04 : 0 }}>
            <motion.div animate={{ y: ['0%', '-4%', '0%'], rotate: [p.tilt, p.tilt + 2, p.tilt] }} transition={loop(3 + i * 0.6, i * 0.5)}
              className="relative aspect-[3/4] overflow-hidden rounded-[8%] shadow-[0_3px_8px_rgba(0,0,0,0.18)]">
              <Image src={p.src} alt="" fill sizes="120px" className={`object-cover ${p.color ? '' : 'grayscale opacity-80'}`} />
            </motion.div>
          </motion.div>
        ))}
      </motion.div>
    </div>
  );
}

// A tiny ASCII tree, every character a cell. One clock runs it all and hover only changes how fast that clock goes
// (eased), so the blinking, the snow and the star never restart when the cursor comes or goes; the star spins only
// while you hover and stays where it stopped.
const TREE = ['    *    ', '   /o\\   ', '  /.*.\\  ', ' /o.o.*\\ ', '/*.o.*.o\\', '   |||   '];
const ORN = { o: ['#ff5b5c', '#f6c85a', '#7ec8ff'], '*': ['#f6c85a', '#ffe9a8'] } as Record<string, string[]>;
const DIM = '#2a4a3a';
const FLAKES = Array.from({ length: 16 }, (_, i) => ({ x: (i * 37) % 100, r: i % 3 ? 0.8 : 1.2, speed: 1 / (6 + (i % 4)), at: (i * 0.37) % 1 }));
export function ChristmasIcon({ hover, px, py }: IconProps) {
  const near = useDepth(px, py, 4), far = useDepth(px, py, 1.5);
  const lights = useRef<(SVGTextElement | null)[]>([]), flakes = useRef<(SVGCircleElement | null)[]>([]), star = useRef<SVGGElement>(null);
  const clock = useRef({ t: 0, speed: 1, spin: 0 }), hovering = useRef(hover);
  hovering.current = hover;
  useAnimationFrame((_, delta) => {
    const c = clock.current, dt = Math.min(delta, 50) / 1000;
    c.speed += ((hovering.current ? 3 : 1) - c.speed) * Math.min(1, dt * 6);
    c.t += dt * c.speed;
    // spin while hovered; after, glide on to the nearest upright pose (the star repeats every 72 degrees)
    if (hovering.current) c.spin = (c.spin + dt * 260) % 360;
    else { const rest = Math.ceil(c.spin / 72) * 72; c.spin += (rest - c.spin) * Math.min(1, dt * 5); }
    lights.current.forEach((el, k) => {
      if (!el) return;
      const set = ORN[el.textContent || 'o'], beat = c.t / 1.4 + (k % 5) * 0.18;
      const on = hovering.current || Math.sin(beat * Math.PI * 2) > -0.3;
      el.setAttribute('fill', on ? set[Math.floor(beat * 2 + k) % set.length] : DIM);
    });
    flakes.current.forEach((el, i) => { if (el) el.setAttribute('transform', `translate(0 ${(((c.t * FLAKES[i].speed + FLAKES[i].at) % 1) * 112).toFixed(2)})`); });
    star.current?.setAttribute('transform', `rotate(${c.spin.toFixed(1)} 50 21.5) translate(50 21.5) scale(${(1 + 0.08 * Math.sin(c.t * 4) + (c.speed - 1) * 0.12).toFixed(3)}) translate(-50 -21.5)`);
  });
  let n = 0;
  return (
    <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_40%,#13233a,#070b12_70%)]">
      <motion.svg viewBox="0 0 100 100" className={svg} style={far}>
        {FLAKES.map((f, i) => <circle key={i} ref={(el) => { flakes.current[i] = el; }} cx={f.x} cy={-5} r={f.r} fill="#e9f1ff" opacity={0.7} />)}
      </motion.svg>
      <motion.svg viewBox="0 0 100 100" className={svg} style={near}>
        <g fontFamily="ui-monospace, Menlo, monospace" fontWeight="700" fontSize="10.5" textAnchor="middle">
          {TREE.map((row, r) => row.split('').map((ch, c) => {
            if (ch === ' ') return null;
            const x = 50 + (c - 4) * 7.4, y = 26 + r * 11.5;
            if (r === 0) return <g key={`${r}-${c}`} ref={star}><text x={x} y={y} fill="#f6c85a" fontSize="14">★</text></g>;
            if (ORN[ch]) { const k = n++; return <text key={`${r}-${c}`} ref={(el) => { lights.current[k] = el; }} x={x} y={y} fill={ORN[ch][0]}>{ch}</text>; }
            return <text key={`${r}-${c}`} x={x} y={y} fill={r === 5 ? '#a8764a' : ch === '.' ? '#3f8a5a' : '#54b86c'}>{ch}</text>;
          }))}
        </g>
      </motion.svg>
    </div>
  );
}

const NOTES = [
  { c: '#f5d94d', rest: { x: 0, y: 4, rotate: -8 }, fan: { x: -18, y: 8, rotate: -20 } },
  { c: '#8fc7a5', rest: { x: 4, y: 0, rotate: 6 }, fan: { x: 18, y: 6, rotate: 18 } },
  { c: '#ed6645', rest: { x: -2, y: -4, rotate: -2 }, fan: { x: 0, y: -14, rotate: -4 } },
];
export function GuestbookIcon({ hover, px, py }: IconProps) {
  const near = useDepth(px, py, 5);
  return (
    <div className="absolute inset-0 bg-[#fbf7ef] [background-image:radial-gradient(#e6dccb_0.9px,transparent_1px)] [background-size:9%_9%]">
      <motion.svg viewBox="0 0 100 100" className={svg} style={near}>
        {NOTES.map(({ c, rest, fan }, i) => (
          <motion.g key={c} initial={rest} animate={hover ? fan : rest}
            transition={{ ...bouncy, delay: hover ? i * 0.05 : 0 }} style={{ transformBox: 'view-box', transformOrigin: '50px 55px' }}>
            <motion.g animate={{ y: [0, -1.5, 0] }} transition={loop(2.8, i * 0.4)}>
            <rect x="30" y="34" width="40" height="38" rx="2.5" fill={c} />
            <path d="M30 34 h40 v5 h-40 z" fill="#000" opacity="0.06" />
            <path d="M36 48 q5 -3 10 0 t10 0 t8 0 M36 56 q5 -3 10 0 t10 0 M36 64 q4 -2 8 0" fill="none" stroke="#2a2a2a" strokeOpacity="0.55" strokeWidth="1.4" strokeLinecap="round" />
            {i === 2 && <path d="M61 61 q2 -4 4.5 0 q2.5 -4 4.5 0 l-4.5 5 z" fill="#fff6ea" />}
            </motion.g>
          </motion.g>
        ))}
        <motion.g initial={{ x: 40, y: 40, rotate: 20 }} animate={hover ? { x: 6, y: 2, rotate: 20 } : { x: 40, y: 40, rotate: 20 }} transition={bouncy}>
          <motion.g animate={{ x: [0, 3, 0], y: [0, -2, 0] }} transition={loop(0.35)}>
          <path d="M60 78 l26 -26 l5 5 l-26 26 z" fill="#f5c34a" stroke="#3a2a1a" strokeWidth="0.9" />
          <path d="M60 78 l5 5 l-8 3 z" fill="#f1d7b0" stroke="#3a2a1a" strokeWidth="0.9" /><path d="M57 86 l1.6 -3.4 l1.8 1.8 z" fill="#3a2a1a" />
          <path d="M86 52 l5 5 l3 -3 l-5 -5 z" fill="#ee8aa0" stroke="#3a2a1a" strokeWidth="0.9" />
        </motion.g>
        </motion.g>
      </motion.svg>
    </div>
  );
}

export function LaunchpadIcon({ hover, px, py }: IconProps) {
  const far = useDepth(px, py, 1.5), mid = useDepth(px, py, 3.5), near = useDepth(px, py, 6);
  return (
    <div className="absolute inset-0 bg-[linear-gradient(180deg,#1b1d4a,#3b2f6e_55%,#6a4a86)]">
      <motion.svg viewBox="0 0 100 100" className={svg} style={far}>
        <Stars fast={false} />
        <circle cx="22" cy="22" r="8" fill="#fff1c4" /><circle cx="25" cy="20" r="7" fill="#262457" />
      </motion.svg>
      <motion.svg viewBox="0 0 100 100" className={svg} style={mid}>
        <path d="M-10 74 Q20 60 45 70 T110 66 V110 H-10 Z" fill="#2f4a4a" />
        {/* the tower: a red lattice */}
        <g stroke="#e2574c" strokeWidth="1.2" fill="none">
          <path d="M66 74 V34 M74 74 V34 M66 34 H74" />
          {[38, 46, 54, 62, 70].map((y) => <path key={y} d={`M66 ${y} L74 ${y + 6} M74 ${y} L66 ${y + 6}`} strokeWidth="0.7" />)}
          <path d="M74 44 H63" />
        </g>
      </motion.svg>
      <motion.svg viewBox="0 0 100 100" className={svg} style={near}>
        {/* smoke puffs at the pad, bigger as it lifts */}
        {[0, 1, 2, 3].map((i) => (
          <motion.g key={i} animate={{ opacity: [0.45, 0.9, 0.45] }} transition={loop(2.4, i * 0.2)}>
            <motion.circle cy={74} fill="#efe6f4" initial={{ r: 2.2, cx: 52 + (i - 1.5) * 5 }}
              animate={{ r: hover ? 6 : 2.2, cx: 52 + (i - 1.5) * (hover ? 10 : 5) }} transition={{ type: 'spring', stiffness: 90, damping: 14 }} />
          </motion.g>
        ))}
      </motion.svg>
      <motion.div className="absolute inset-0" style={near}>
        {/* the flight (up on hover, a slow drift back down that settles with a little bounce on the pad) is its own
            layer, so the rumble on the pad underneath never stops or restarts */}
        <motion.div className="absolute inset-0" animate={{ y: hover ? '-34%' : '0%' }}
          transition={hover ? { ...bouncy, stiffness: 140 } : { type: 'spring', stiffness: 45, damping: 9, mass: 1.3 }}>
          <Layer ox={52} oy={58} animate={{ y: ['0%', '-1%', '0%'], rotate: [-2, 2, -2] }} transition={loop(1.2)}>
            <g transform="translate(52 58) scale(0.9)"><Rocket flame={hover} /></g>
          </Layer>
        </motion.div>
      </motion.div>
      <motion.svg viewBox="0 0 100 100" className={svg} style={near}>
        <path d="M-10 80 Q25 70 50 78 T110 76 V110 H-10 Z" fill="#203636" />
        {[[8, 82], [22, 86], [84, 84], [94, 88], [36, 90]].map(([x, y], i) => <path key={i} d={`M${x} ${y} l1 -6 l1 6 M${x + 2} ${y} l2 -5`} stroke="#4f7a5a" strokeWidth="0.9" fill="none" />)}
        {[[14, 70], [88, 62], [30, 78]].map(([x, y], i) => (
          <motion.circle key={i} cx={x} cy={y} r="0.9" fill="#f6f08a" animate={{ opacity: [0, 1, 0], y: [0, -3, 0] }} transition={loop(1.8, i * 0.6)} />
        ))}
      </motion.svg>
    </div>
  );
}

// the paper town: real pop-up cards (HTML, so they can fold in 3D) that spring up from the page when you hover
function Piece({ hover, i, className, style, children }: { hover: number; i: number; className: string; style?: CSSProperties; children: ReactNode }) {
  // `hover` counts hovers: each new one restarts the CSS fold (globals.css .paper-pop: down flat, up past upright,
  // settle), and leaving changes nothing, so a fold in progress always finishes
  return (
    <div key={hover} className={`absolute origin-bottom [filter:drop-shadow(1.5px_2.5px_0_rgba(90,60,30,.35))] ${hover ? 'paper-pop' : ''} ${className}`} style={{ ...style, ['--d' as string]: `${i * 0.06}s` }}>
      {children}
    </div>
  );
}
const HOUSES = [['#b45a3c', '#535767'], ['#ddc59a', '#6c4c40'], ['#9c4b37', '#535767'], ['#7c9590', '#535767']];
export function PaperTownIcon({ hover: hovering, px, py }: IconProps) {
  const [hover, setHover] = useState(0);
  useEffect(() => { if (hovering) setHover((n) => n + 1); }, [hovering]);
  const back = useDepth(px, py, 1.5), mid = useDepth(px, py, 3.5), front = useDepth(px, py, 6);
  return (
    <div className="absolute inset-0 bg-[#d3c59e]">
      <motion.div className="absolute inset-0" style={back}>
        <Piece hover={hover} i={0} className="bottom-[46%] left-[-8%] h-[34%] w-[70%]"><svg viewBox="0 0 70 34" className="h-full w-full"><path d="M0 34 Q15 4 35 12 T70 8 V34 Z" fill="#9b8a5e" /><path d="M0 34 Q18 16 40 20 T70 18 V34 Z" fill="#b39b66" /></svg></Piece>
        <Piece hover={hover} i={1} className="bottom-[46%] right-[-6%] h-[30%] w-[60%]"><svg viewBox="0 0 60 30" className="h-full w-full"><path d="M0 30 Q22 2 42 10 T60 6 V30 Z" fill="#a8946a" /></svg></Piece>
      </motion.div>
      <motion.div className="absolute inset-0" style={mid}>
        {HOUSES.map(([wall, roof], k) => (
          <Piece key={k} hover={hover} i={2 + k} className="bottom-[44%] h-[26%] w-[17%]" style={{ left: `${30 + k * 15.5}%` }}>
            <svg viewBox="0 0 17 26" className="h-full w-full">
              <path d="M0 9 L8.5 2 L17 9 V26 H0 Z" fill={wall} /><path d="M-1 9.5 L8.5 1 L18 9.5 L16 10 L8.5 3.6 L1 10 Z" fill={roof} />
              <rect x="12" y="1.5" width="2.4" height="5" fill="#7e3e2c" />
              {[[3, 12], [10, 12], [3, 18]].map(([x, y]) => <rect key={`${x}${y}`} x={x} y={y} width="4" height="4.4" fill="#ffcf6a" stroke="#f1e4c6" strokeWidth="0.7" />)}
              <rect x="10.5" y="18.5" width="3.6" height="7.5" fill="#2f5a52" />
            </svg>
          </Piece>
        ))}
        <Piece hover={hover} i={6} className="bottom-[44%] left-[8%] h-[30%] w-[18%]">
          <svg viewBox="0 0 18 30" className="h-full w-full"><rect x="7.5" y="16" width="3" height="14" fill="#5e3a26" /><circle cx="9" cy="10" r="8.5" fill="#d9822b" />
            {[[5, 7, '#e2aa3a'], [12, 6, '#b8452e'], [8, 13, '#e2aa3a'], [13, 12, '#8b3b30'], [4, 12, '#b8452e']].map(([x, y, c], j) => <ellipse key={j} cx={x as number} cy={y as number} rx="2.2" ry="1.3" fill={c as string} transform={`rotate(${j * 40} ${x} ${y})`} />)}</svg>
        </Piece>
      </motion.div>
      {/* the river is printed on the page; the bridge stands over it */}
      <svg viewBox="0 0 100 100" className={svg}><path d="M-5 62 Q30 52 55 60 T105 56 V76 Q70 72 50 78 T-5 76 Z" fill="#efe3c4" /><path d="M-5 64 Q30 55 55 62 T105 58 V73 Q70 69 50 75 T-5 73 Z" fill="#5d8e9c" />
        {[[14, 66], [40, 63], [72, 64], [86, 62]].map(([x, y]) => <path key={x} d={`M${x} ${y} q3 -1.5 6 0`} stroke="#f2e9d6" strokeWidth="0.9" fill="none" strokeLinecap="round" />)}</svg>
      <motion.div className="absolute inset-0" style={front}>
        <Piece hover={hover} i={7} className="bottom-[22%] left-[26%] h-[24%] w-[46%]">
          <svg viewBox="0 0 46 24" className="h-full w-full"><path d="M0 24 Q23 -6 46 24 L42 24 Q23 2 4 24 Z" fill="#e7b62e" />
            {[6, 12, 18, 23, 28, 34, 40].map((x) => <path key={x} d={`M${x} ${24 - Math.sin((x / 46) * Math.PI) * 17} V24`} stroke="#b5861b" strokeWidth="1.1" />)}
            <path d="M0 18.5 H46 V21 H0 Z" fill="#857d72" /></svg>
        </Piece>
        <Piece hover={hover} i={8} className="bottom-[6%] left-[6%] h-[14%] w-[22%]"><svg viewBox="0 0 22 14" className="h-full w-full"><path d="M0 14 Q2 3 8 4 Q11 0 15 3 Q21 2 22 14 Z" fill="#7a7f45" /><circle cx="8" cy="8" r="1.2" fill="#b8452e" /><circle cx="14" cy="7" r="1.2" fill="#f0d48a" /></svg></Piece>
        <Piece hover={hover} i={9} className="bottom-[8%] right-[10%] h-[10%] w-[10%]"><svg viewBox="0 0 10 10" className="h-full w-full"><ellipse cx="3.4" cy="6" rx="3.3" ry="3.6" fill="#d8742a" /><ellipse cx="6.6" cy="6" rx="3.3" ry="3.6" fill="#d8742a" /><ellipse cx="5" cy="6" rx="3.4" ry="3.9" fill="#e88a34" /><rect x="4.4" y="0.6" width="1.2" height="2.4" fill="#4f5a2e" /></svg></Piece>
      </motion.div>
    </div>
  );
}

// The pomodoro in miniature: the real glass, a "25"; the light follows the pointer, and hover makes the digits hop.
export function PomodoroIcon({ hover, px, py }: IconProps) {
  return <GlassText tile text="25" hover={hover} px={px} py={py} />;
}

// Light in miniature: a lace bubble around a point, with a few squares waiting to be lit.
export function LightIcon({ hover, px, py }: IconProps) {
  const back = useDepth(px, py, 2), front = useDepth(px, py, 5);
  return (
    <div className="absolute inset-0 bg-black">
      <motion.svg viewBox="0 0 100 100" className={svg} style={front}>
        {[[14, 22], [82, 16], [88, 70], [20, 82], [60, 90]].map(([x, y]) => <rect key={x} x={x} y={y} width="3" height="3" fill="none" stroke="#fff" strokeWidth="0.6" />)}
      </motion.svg>
      <motion.svg viewBox="0 0 100 100" className={svg} style={back}>
        <motion.g animate={{ scale: hover ? 1.25 : 1 }} transition={{ type: 'spring', stiffness: 220, damping: 12 }} style={{ transformOrigin: '50px 50px' }}>
          {Array.from({ length: 16 }, (_, i) => <ellipse key={i} cx="50" cy="50" rx="27" ry={Math.abs(27 * Math.cos((i * Math.PI) / 16)).toFixed(2)} transform={`rotate(${i * 11.25} 50 50)`} fill="none" stroke="#fff" strokeWidth="0.35" opacity={0.3 + (i % 4) * 0.18} />)}
          <circle cx="50" cy="50" r="6" fill="#fff" opacity="0.18" /><circle cx="50" cy="50" r="2" fill="#fff" />
        </motion.g>
      </motion.svg>
    </div>
  );
}
