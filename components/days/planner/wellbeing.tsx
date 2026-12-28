'use client';

import { memo, useEffect, useId, useMemo, useRef, useState, type PointerEvent } from 'react';
import { Flame, Pause, Play } from 'lucide-react';
import { motion, useReducedMotion } from 'framer-motion';
import { dayKey } from '@/lib/days';
import { usePlanner } from './context';
import { adjusted, type PlannerData } from './model';
import s from './wellbeing.module.css';

function pointOnDial(hours: number, radius = 127) {
  const angle = Math.PI * hours / 12;
  return { x: 170 - Math.cos(angle) * radius, y: 154 - Math.sin(angle) * radius };
}

function readDial(event: PointerEvent<SVGSVGElement>) {
  const svg = event.currentTarget;
  const point = svg.createSVGPoint();
  point.x = event.clientX;
  point.y = event.clientY;
  const { x, y } = point.matrixTransform(svg.getScreenCTM()!.inverse());
  const angle = Math.atan2(Math.max(0, 154 - y), 170 - x);
  return Math.round(48 * angle / Math.PI) / 4;
}

const Stars = memo(function Stars() {
  return (
    <svg aria-hidden className={s.stars} viewBox="0 0 380 425" preserveAspectRatio="none">
      {Array.from({ length: 57 }, (_, i) => {
        const x = (i * 2383 + i * i * 57) % 379;
        const y = (i * 457 + i * i * 73) % 347 + 4;
        if ((x > 80 && x < 300 && y > 133 && y < 268) || y < 48) return null;
        return <circle key={i} cx={x} cy={y} r={.48 + (i % 6) * .17} fill="#e8eeff" opacity={.4 + (i % 4) * .16}/>;
      })}
    </svg>
  );
});

export function Sleep() {
  const { data, update, today } = usePlanner();
  const [drag, setDrag] = useState<number | null>(null);
  const id = useId();
  const target = data.habits.find(h => h.id === 'sleep')?.target || 8;
  const hours = drag ?? data.days[today]?.values.sleep ?? 0;
  const { x, y } = pointOnDial(Math.min(12, hours));
  const setSleep = (value: number) => update(d => adjusted(d, today, 'sleep', Math.min(12, Math.max(0, value))));
  const label = hours >= target ? 'Well rested' : hours > 0 ? `${target - hours}h to go` : `${target}h goal`;
  return (
    <section id="sleep" className={`widget ${s.sleep}`}>
      <Stars/>
      <header className={s.head}><h2>Sleep</h2><span>{label}</span></header>
      <svg className={s.dial} viewBox="0 0 340 191" role="slider" tabIndex={0}
        aria-label="Hours slept" aria-valuetext={`${hours} hours`} aria-valuemin={0} aria-valuemax={12} aria-valuenow={hours}
        onKeyDown={e => {
          const keys: Record<string, number> = {
            ArrowRight: hours + .25, ArrowUp: hours + .25, ArrowLeft: hours - .25, ArrowDown: hours - .25,
            Home: 0, End: 12, PageUp: hours + 1, PageDown: hours - 1,
          };
          if (keys[e.key] !== undefined) { e.preventDefault(); setSleep(keys[e.key]); }
        }}
        onPointerDown={e => {
          if (!e.isPrimary || e.button !== 0) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          setDrag(readDial(e));
        }}
        onPointerMove={e => {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) setDrag(readDial(e));
        }}
        onPointerUp={e => {
          if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
          setSleep(readDial(e));
          setDrag(null);
        }}
        onLostPointerCapture={() => setDrag(null)}>
        <defs>
          <linearGradient id={id}>
            <stop stopColor="#a47cef"/><stop offset="1" stopColor="#ffe7bc"/>
          </linearGradient>
          <linearGradient id={id + 'moon'} x2=".8" y2=".8">
            <stop stopColor="#fff"/><stop offset="1" stopColor="#dddcff"/>
          </linearGradient>
        </defs>
        <g strokeWidth={12} strokeLinecap="round" fill="none">
          <path d="M43 154A127 127 0 0 1 297 154" stroke="#bebefe" opacity=".16"/>
          {hours > 0 && <path d={`M43 154A127 127 0 0 1 ${x} ${y}`} stroke={`url(#${id})`}/>}
        </g>
        {Array.from({ length: 13 }, (_, hour) => {
          const tick = pointOnDial(hour, 107);
          return <circle key={hour} cx={tick.x} cy={tick.y} r={1.65} fill="#ddddff" opacity={.48}/>;
        })}
        <g transform={`translate(${x} ${y})`}>
          <circle r={36} fill="#e2e6ff" opacity=".14"/>
          <circle r={21.5} fill={`url(#${id}moon)`}/>
          <g fill="#b5b3db" opacity=".44">
            <circle cx={-7} cy={-4} r={4.6}/><circle cx={6} cy={5} r={5.7}/><circle cx={5} cy={-11} r={2.9}/>
          </g>
        </g>
        <text x="170" y="130" textAnchor="middle" fill="white" className={s.hours}>
          {hours}<tspan fontSize="28">h</tspan>
        </text>
        <text x="170" y="159" textAnchor="middle" fontSize="15" fill="#ddd9ff">Drag the moon</text>
      </svg>
      <div className={s.week}>
        {Array.from({ length: 7 }, (_, i) => {
          const date = new Date(today + 'T12:00:00');
          date.setDate(date.getDate() - 6 + i);
          const h = i === 6 ? hours : data.days[dayKey(date)]?.values.sleep;
          const title = date.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })
            + (h == null ? ', no entry' : `, ${h} hours`);
          return (
            <span key={i} title={title} aria-label={title}>
              <span className={s.track}><span style={{ height: Math.min(100, (h || 0) * 11) + '%' }}/></span>
              {'SMTWTFS'[date.getDay()]}
            </span>
          );
        })}
      </div>
    </section>
  );
}

const colors = ['#56965a', '#7abd74', '#a1dc8d', '#f3a1ba', '#ffd4df', '#ffeced'];
// Fixed coordinates keep the canopy identical as the other widgets update.
function blossoms(count: number, seed: number, rear: boolean) {
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  return Array.from({ length: count }, (_, index) => {
    const angle = (1.14 * random() - .07) * Math.PI;
    const spread = (random() - .5) * (29 + 42 * Math.sin(angle));
    const x = Math.round(166 + (132 + spread) * Math.cos(angle));
    const y = Math.round(151 - (107 + spread) * Math.sin(angle));
    const color = Math.floor(random() * (rear ? 3 : 6));
    const rotation = Math.round(180 * random());
    return <ellipse key={index} rx={6 + Math.round(random() * 4)} ry={8 + Math.round(random() * 5)}
      transform={`translate(${x} ${y}) rotate(${rotation})`} fill={colors[color]}/>;
  });
}

const leaves = blossoms(148, 473, true);
const flowers = blossoms(245, 2027, false);

const Tree = memo(function Tree({ stage }: { stage: number }) {
  const scale = Math.min(1, .55 + stage * .05);
  return (
    <g transform={`translate(170 304) scale(${scale}) translate(-170 -304)`}>
      {leaves}
      <g stroke="#946951" fill="none" strokeLinecap="round" strokeLinejoin="round">
        <path strokeWidth={9} d="M179 231L157 155L132 104L121 68M180 221L197 173L202 111L219 65M179 202L172 129L151 75M161 176L129 152L102 107M173 157L198 123L245 88M198 174L228 146L242 103"/>
        <path strokeWidth={5} d="M160 163L157 88L146 58M135 109L88 95L64 116M172 136L187 81L210 49M165 111L129 75L96 62M131 150L84 147L41 164M113 127L71 108M103 110L92 76M202 118L171 81L172 32M216 110L259 95L274 102M228 145L259 132L294 150M257 133L280 96M244 91L253 61"/>
        <path strokeWidth={2.6} d="M147 98L109 75L104 42M179 104L139 67L126 38M145 126L102 112L73 118L49 146L31 149M155 73L183 42M191 92L147 44M61 156L45 129L54 107M82 147L63 131L45 137M72 109L35 110M133 104L132 60L148 29M167 99L218 37M104 87L120 48M207 89L249 52M229 97L242 50M171 104L141 58M185 124L198 70L230 30M111 112L82 69M134 87L161 53M254 96L219 54M230 140L265 115L293 107M263 134L287 133L308 174M241 112L277 98L298 142M212 90L236 65M71 114L80 78M225 100L259 83M52 155L29 174M281 143L299 145"/>
      </g>
      <path d="M159 304L170 227L151 163L172 199L170 129L185 187L203 160L185 231L181 304Z" fill="#946951"/>
      {flowers.slice(0, Math.min(flowers.length, 58 + stage * 21))}
    </g>
  );
});

const stages = ['Sprout', 'Seedling', 'Sapling', 'Young tree', 'Tree', 'Grove', 'Blossom', 'Woodland', 'Orchard', 'Forest', 'Wildwood'];

export function Orchard() {
  const { stats: { level, xp, streak, levelXP, levelGoal } } = usePlanner();
  const [shake, setShake] = useState(0);
  const reduceMotion = useReducedMotion();
  const stage = Math.min(9, level);
  const name = stages[Math.min(stages.length, level) - 1];
  const next = stages[level] ?? ('level ' + (level + 1));
  return (
    <section id="orchard" className={`widget ${s.orchard}`}>
      <header className={s.head}>
        <h2>{name}</h2>
        <span className={s.streak} title={`${streak} day streak`}><Flame size={14}/>{streak}</span>
      </header>
      <p>Level {level}, {levelGoal - levelXP} XP until {next}</p>
      <button className={s.tree} aria-label="Shake the tree" onClick={() => setShake(n => n + 1)}>
        <svg viewBox="0 0 340 346" aria-hidden>
          <ellipse cx={170} cy={321} rx={166} ry={24} fill="#80cb70" opacity=".18"/>
          <path d="M14 323Q159 255 326 325Z" fill="#81c675"/>
          <path d="M43 324Q165 277 304 325Z" fill="#9ad88c"/>
          <motion.g animate={shake && !reduceMotion ? { rotate: [0, 4, -4, 3, -1.5, .6, 0] } : { rotate: 0 }}
            transition={{ duration: .64 }} style={{ transformOrigin: '170px 304px' }}>
            <Tree stage={stage}/>
          </motion.g>
          {shake > 0 && !reduceMotion && Array.from({ length: 18 }, (_, i) => {
            const x = 170 + Math.cos(i * 7.17) * (36 + i * 5);
            const y = 55 + i * 47 % 96;
            return <motion.ellipse key={`${shake}-${i}`} rx={7.5} ry={5} fill={colors[(i + shake) % colors.length]}
              initial={{ x, y, opacity: 1 }}
              animate={{ x: [x, x + i - 24, x + 28 - i, x + 2 * i - 7], y: 323, opacity: [1, 1, 1, 0], rotate: 40 + i * 24 }}
              transition={{ delay: (i % 7) * .055, duration: 1.1 + i * .034, ease: 'easeInOut' }}/>;
          })}
        </svg>
      </button>
      <div className={s.xpTrack}><span style={{ width: levelXP / levelGoal * 100 + '%' }}/></div>
      <div className={s.xp}><span>{levelXP} of {levelGoal} XP</span><span>{xp} earned today</span></div>
    </section>
  );
}

export function Breathe() {
  const { today, update } = usePlanner();
  const [minutes, setMinutes] = useState(1);
  const [elapsed, setElapsed] = useState(0);
  const [state, setState] = useState<'idle' | 'active' | 'paused' | 'done'>('idle');
  const start = useRef(0);
  const duration = minutes * 60;
  const active = state === 'active';
  const running = active || state === 'paused';

  useEffect(() => {
    if (!active) return;
    function tick() {
      const seconds = Math.floor((Date.now() - start.current) / 1000);
      if (seconds < duration) return setElapsed(seconds);
      window.clearInterval(timer);
      setState('done');
      setElapsed(0);
      update(d => adjusted(d, today, 'meditation', (d.days[today]?.values.meditation || 0) + minutes));
    }
    const timer = window.setInterval(tick, 250);
    return () => window.clearInterval(timer);
  }, [active, minutes, duration, today, update]);

  const toggle = () => {
    if (active) return setState('paused');
    start.current = Date.now() - elapsed * 1000;
    setState('active');
  };
  const left = duration - elapsed;
  const time = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
  const label = active ? (elapsed % 10 < 4 ? 'Breathe in' : 'Breathe out') : running ? 'Resume' : 'Begin';
  return (
    <section id="breathe" className={`widget ${s.breathe}`}>
      <header className={s.head}>
        <h2>Breathe</h2>
        <span>{running ? `${time} left` : state === 'done' ? `${minutes} min logged` : 'A minute is enough'}</span>
      </header>
      <button className={s.flower} onClick={toggle} aria-label={active ? 'Pause breathing' : label}>
        <svg viewBox="-100 -100 200 200" aria-hidden className={running ? s.cycle : ''} style={{ animationPlayState: active ? 'running' : 'paused' }}>
          {Array.from({ length: 8 }, (_, i) => (
            <circle key={i} cx={0} cy={-39} r={46} fill={i % 2 ? '#cccbff' : '#b3f5e0'} opacity=".33" transform={`rotate(${45 * i})`}/>
          ))}
        </svg>
        <span>{label}</span>
      </button>
      <div className={s.durations}>
        {running ? <>
          <button onClick={toggle}>{active ? <Pause size={12}/> : <Play size={12}/>}{active ? 'Pause' : 'Resume'}</button>
          <button onClick={() => { setElapsed(0); setState('idle'); }}>Cancel</button>
        </> : [1, 3, 5, 10].map(n => (
          <button key={n} aria-pressed={n === minutes} onClick={() => { setMinutes(n); setState('idle'); }}>{n} min</button>
        ))}
      </div>
    </section>
  );
}

const areas = ['Body', 'Mind', 'Life'];
const rings = ['#ff8f9f', '#a9baff', '#86e6c9'];

export function LifeBalance() {
  const { stats: { balance } } = usePlanner();
  const average = Math.round(balance.reduce((sum, n) => sum + n, 0) / 3);
  return (
    <section id="balance" className={`widget ${s.balance}`}>
      <h2>Life balance</h2>
      <div className={s.chart}>
        <div className={s.rings}>
          <svg viewBox="0 0 180 180" fill="none" strokeWidth={15} strokeLinecap="round" aria-hidden>
            {balance.map((amount, i) => (
              <g key={areas[i]} transform="rotate(-90 90 90)">
                <circle cx={90} cy={90} r={81 - i * 20} stroke={rings[i]} opacity=".11"/>
                <circle className={s.ring} cx={90} cy={90} r={81 - i * 20} stroke={rings[i]} pathLength={100}
                  strokeDasharray="100" strokeDashoffset={100 - amount} opacity={amount ? 1 : 0}/>
              </g>
            ))}
          </svg>
          {average}%
        </div>
        <dl>{areas.map((area, i) => (
          <div key={area}><dt><span style={{ backgroundColor: rings[i] }}/>{area}</dt><dd>{balance[i]}%</dd></div>
        ))}</dl>
      </div>
    </section>
  );
}

const historyDate = new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
const historyLength = 38 * 7;

// Keep the same definition of a check-in as the garden streak, including partial progress.
const History = memo(function History({ days, today }: Pick<PlannerData, 'days'> & { today: string }) {
  const [selected, select] = useState<number | null>(null);
  const dates = useMemo(() => {
    const date = new Date(today + 'T12:00:00');
    date.setDate(date.getDate() - historyLength);
    return Array.from({ length: historyLength }, () => {
      date.setDate(date.getDate() + 1);
      return { key: dayKey(date), dateLabel: historyDate.format(date) };
    });
  }, [today]);
  const entries = useMemo(() => dates.map(({ key, dateLabel }) => {
    const count = Object.values(days[key]?.values ?? {}).filter(n => n > 0).length;
    const label = dateLabel + ' · ' + count + (count === 1 ? ' habit logged' : ' habits logged');
    return { key, label, count };
  }), [dates, days]);

  return (
    <section id="consistency" className={`widget wide ${s.consistency}`}>
      <header className={s.head}>
        <h2>Consistency, last 38 weeks</h2>
        {selected !== null && <output>{entries[selected].label}</output>}
      </header>
      <div className={s.weeks} dir="rtl">
        <div dir="ltr" className={s.history} onPointerLeave={e => {
          if (e.pointerType === 'mouse') select(null);
        }}>
          {entries.map(({ key, label, count }, i) => (
            <button key={key} aria-label={label} data-logged={count > 0} data-active={i === selected}
              tabIndex={i === (selected ?? historyLength - 1) ? 0 : -1}
              onFocus={() => select(i)} onBlur={() => select(null)}
              onClick={e => { e.currentTarget.focus({ preventScroll: true }); select(i); }}
              onPointerEnter={e => { if (e.pointerType === 'mouse') select(i); }}
              onKeyDown={e => {
                const offsets: Record<string, number> = { ArrowLeft: -7, ArrowRight: 7, ArrowUp: -1, ArrowDown: 1, Home: -i, End: dates.length - 1 - i };
                if (e.key === 'Escape') return select(null);
                if (!(e.key in offsets)) return;
                e.preventDefault();
                const next = e.currentTarget.parentElement?.children[i + offsets[e.key]];
                if (next instanceof HTMLButtonElement) next.focus();
              }}/>
          ))}
        </div>
      </div>
    </section>
  );
});

export function Consistency() {
  const { data, today } = usePlanner();
  return <History days={data.days} today={today}/>;
}
