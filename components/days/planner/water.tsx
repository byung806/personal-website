'use client';

import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { ChevronsUpDown, Minus, Plus } from 'lucide-react';
import { usePlanner } from './context';
import { adjusted } from './model';
import s from './habits.module.css';

const base = 171;
const depth = 136;

function Lemon() {
  return (
    <g transform="translate(204 14) rotate(12)">
      <circle r="21" fill="#fbd157"/>
      <circle r="19" fill="#fffdcf"/>
      {Array.from({ length: 9 }, (_, i) => (
        <path key={i} transform={`rotate(${i * 40})`} d="M-.6 -3 Q0 -1 .6 -3 L4.9 -15 Q5.2 -17 3.3 -17.1 A18 18 0 0 0 -3.5 -17 Q-5 -16.6 -4.7 -15 Z"
          fill={i % 2 ? '#ffe780' : '#fcd955'}/>
      ))}
      <path d="M-13 -12 Q-7 -18 0 -18" fill="none" stroke="white" strokeWidth="1.8" strokeLinecap="round"/>
    </g>
  );
}

function Pitcher() {
  return (
    <g className={s.jug}>
      <path d="M176 -39 C181 -66 218 -57 216 -32" fill="none" stroke="#f5f8ff" strokeWidth="3"/>
      <path d="M156 -5 L171 -42 C190 -34 192 -43 215 -34 Q230 -29 226 -20 L216 4 Q213 13 202 10 Q187 7 181 -1 C174 -10 162 -14 156 -5Z"
        fill="#eaf2ff" fillOpacity=".34" stroke="#eaf2ff" strokeOpacity=".5"/>
      <path d="M156 -5 L161 -17 H225 L216 4 Q213 13 202 10 Q187 7 181 -1 C174 -10 162 -14 156 -5Z" fill="#9ac5e4"/>
      <path d="M194 0 Q202 4 209 4" stroke="#e4f9ff" strokeWidth="2" strokeLinecap="round" fill="none"/>
    </g>
  );
}

function Glass({ amount, target, pouring, set }: {
  amount: number; target: number; pouring: boolean; set: (value: number) => void;
}) {
  const uid = useId().replace(/:/g, '');
  const paint = (id: string) => `url(#${uid}${id})`;
  const [dragging, setDragging] = useState(false);
  const ratio = Math.min(amount / target, 1);
  const level = base - depth * ratio;
  const lift = { transform: `translateY(${level}px)` };
  const tilt = 49 + 15 * ratio;

  function drag(e: PointerEvent<SVGGElement>) {
    const transform = e.currentTarget.getScreenCTM();
    if (!transform) return;
    const { y } = new DOMPoint(e.clientX, e.clientY).matrixTransform(transform.inverse());
    const next = Math.round(Math.max(0, Math.min(1, (base - y) / depth)) * target);
    if (next !== amount) set(next);
  }

  function adjust(e: KeyboardEvent<SVGGElement>) {
    const next: Record<string, number> = {
      ArrowUp: amount + 1, ArrowRight: amount + 1, ArrowDown: amount - 1, ArrowLeft: amount - 1,
      PageUp: amount + 2, PageDown: amount - 2, Home: 0, End: target,
    };
    if (next[e.key] !== undefined) {
      e.preventDefault();
      set(next[e.key]);
    }
  }

  return (
    <svg viewBox="0 0 288 188" className={s.glass} data-pouring={pouring} data-dragging={dragging}>
      <defs>
        <linearGradient id={uid + 'glass'}>
          <stop stopColor="#e6edff" stopOpacity=".31"/>
          <stop offset=".18" stopColor="#d2defb" stopOpacity=".15"/>
          <stop offset=".52" stopColor="#fff" stopOpacity=".06"/>
          <stop offset=".88" stopColor="#eaf5ff" stopOpacity=".12"/>
          <stop offset="1" stopColor="#e7f3ff" stopOpacity=".31"/>
        </linearGradient>
        <linearGradient id={uid + 'body'} x2="0" y2="1">
          <stop stopColor="#a4d9ff"/>
          <stop offset=".52" stopColor="#91c3eb"/>
          <stop offset="1" stopColor="#5182ac"/>
        </linearGradient>
        <linearGradient id={uid + 'glare'}>
          <stop stopColor="#40759f" stopOpacity=".4"/>
          <stop offset=".28" stopColor="#dcf0ff" stopOpacity=".44"/>
          <stop offset=".52" stopColor="#deedff" stopOpacity=".05"/>
          <stop offset=".86" stopColor="#e3f6ff" stopOpacity=".13"/>
          <stop offset="1" stopColor="#5089bb" stopOpacity=".38"/>
        </linearGradient>
        <linearGradient id={uid + 'ice'} x2=".85" y2="1">
          <stop stopColor="#fff" stopOpacity=".95"/>
          <stop offset=".42" stopColor="#dcedff" stopOpacity=".44"/>
          <stop offset="1" stopColor="#f0fcff" stopOpacity=".72"/>
        </linearGradient>
        <linearGradient id={uid + 'jet'}>
          <stop stopColor="#95bbd8"/>
          <stop offset=".5" stopColor="#f9fdff"/>
          <stop offset="1" stopColor="#bdd9f7"/>
        </linearGradient>
        <clipPath id={uid + 'inside'}>
          <path d="M76 20 H212 L196 164 Q195 170 189 171 Q144 177 99 171 Q93 170 92 164Z"/>
        </clipPath>
        <clipPath id={uid + 'liquid'}>
          <rect className={s.level} style={lift} width="288" height="184"/>
        </clipPath>
        <clipPath id={uid + 'jetClip'}>
          <rect x="145" y="-6" width="26" height="187"/>
        </clipPath>
      </defs>
      <g aria-hidden="true">
        <ellipse cx="144" cy="18" rx="72" ry="10" fill="#fff" fillOpacity=".02" stroke="#fff" strokeOpacity=".07"/>
        <path d="M72 18 Q144 33 216 18 L199 174 Q198 179 191 181 Q144 189 97 181 Q90 179 89 174Z"
          fill={paint('glass')} stroke="#deefff" strokeOpacity=".18"/>
        <g clipPath={paint('inside')}>
          <g clipPath={paint('liquid')}>
            <rect width="288" height="176" fill={paint('body')}/>
            <rect x="76" width="136" height="176" fill={paint('glare')}/>
            <g fill="#fff" fillOpacity=".42">
              <circle cx="129" cy="145" r="1.2"/><circle cx="124" cy="120" r="1.1"/>
              <circle cx="118" cy="152" r=".8"/><circle cx="133" cy="161" r="1.1"/>
            </g>
            {pouring && (
              <g className={s.level} style={lift}>
                {Array.from({ length: 32 }, (_, i) => (
                  <circle key={i} cx={153 + Math.sin(i * 2.8) * 12} cy="0" r={.7 + (i % 6) * .22}
                    fill="#e5f5ff" fillOpacity=".33" stroke="#fff" strokeOpacity=".53" strokeWidth=".55"
                    className={s.bubble} style={{ animationDelay: `${i * 23}ms` }}/>
                ))}
              </g>
            )}
          </g>
        </g>
        <g className={s.level} style={{ ...lift, opacity: amount ? 1 : 0 }}>
          <ellipse cx="144" rx={tilt} ry="8.7" fill="#d9f1ff" fillOpacity=".67" stroke="#fff" strokeOpacity=".78"/>
          {[-24, 1, 24].map((x, i) => (
            <g key={x} transform={`translate(${144 + x} ${i === 1 ? 4 : 3}) rotate(${[19, -9, 24][i]}) scale(${i === 1 ? 1.16 : 1})`}>
              <g className={s.cube} style={{ animationDelay: `${i * 65}ms` }}>
                <rect x="-10" y="-10" width="20" height="20" rx="4.5" fill={paint('ice')} stroke="#f8fcff" strokeOpacity=".86"/>
                <path d="M-6 -2 Q-6 -6 -2 -6" stroke="white" strokeWidth="1.5" strokeLinecap="round" fill="none"/>
              </g>
            </g>
          ))}
          <path className={s.splash} d="M145 1 Q137 -12 151 -6 Q151 -16 158 -7 Q169 -16 164 -4 Q176 -8 166 1 Q157 4 145 1Z" fill="#e4f4ff"/>
        </g>
        <g clipPath={paint('jetClip')} className={s.stream}>
          <rect className={s.level} style={lift} x="155" y="-185" width="5.8" height="186" fill={paint('jet')}/>
        </g>
        <Pitcher/>
        <g fill="none" stroke="white" strokeLinecap="round">
          <path d="M74 20 C90 30 197 30 214 20" strokeOpacity=".86"/>
          <path d="M83 36 L92 132 M93.5 145 L94.3 152" strokeOpacity=".64" strokeWidth="3.6"/>
          <path d="M89 45 L94 100 M211 26 L206 69" strokeOpacity=".54" strokeWidth="1.1"/>
          {Array.from({ length: Math.min(target, 16) }, (_, i) => {
            const y = base - depth * (i + 1) / Math.min(target, 16);
            const x = 191 + (base - y) / 10;
            return <path key={i} d={`M${x} ${y - 1} l${i % 2 ? -11 : -7} 2`} strokeOpacity={y >= level ? '.87' : '.56'}/>;
          })}
        </g>
        <ellipse cx="144" cy="174" rx="45" ry="5.3" fill="#eaf4ff" fillOpacity=".4"/>
        <g className={s.lemon} data-ripe={ratio === 1 && !pouring}><Lemon/></g>
      </g>
      <g role="slider" tabIndex={0} aria-label="Glasses of water" aria-valuemin={0} aria-valuemax={target}
        aria-valuenow={amount} aria-orientation="vertical" onKeyDown={adjust} className={s.waterSlider}
        onPointerDown={e => {
          if (e.button !== 0 || !e.isPrimary) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          setDragging(true);
          drag(e);
        }}
        onPointerMove={e => { if (e.currentTarget.hasPointerCapture(e.pointerId)) drag(e); }}
        onLostPointerCapture={() => setDragging(false)}>
        <rect x="66" y="10" width="183" height="178" fill="transparent"/>
        <g className={s.level} style={lift}>
          <g transform={`translate(${211 + (base - level) / 10} 0)`}>
            <circle r="11" fill="#fff" className={s.knob}/>
            <ChevronsUpDown color="#353746" size={12} x={-6} y={-6}/>
          </g>
        </g>
      </g>
    </svg>
  );
}

export function Water() {
  const { data, today, update } = usePlanner();
  const habit = data.habits.find(h => h.id === 'water');
  const target = habit?.target ?? 8;
  const amount = Math.min(target, data.days[today]?.values.water ?? 0);
  const [pouring, setPouring] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => () => clearTimeout(timer.current), []);

  function set(value: number, pour = false) {
    clearTimeout(timer.current);
    setPouring(pour);
    if (pour) timer.current = setTimeout(() => setPouring(false), 900);
    update(d => adjusted(d, today, 'water', Math.max(0, Math.min(target, value))));
  }

  return (
    <section className={`widget ${s.water}`} id="water">
      <h2>{habit?.title ?? 'Drink water'}</h2>
      <p className={s.note} aria-live="polite"><b>{amount} of {target}</b>{amount >= target ? ', all done' : target === 1 ? ' glass' : ' glasses'}</p>
      <div className={s.stage}><Glass amount={amount} target={target} pouring={pouring} set={set}/></div>
      <div className={s.pourControls}>
        <button aria-label="Remove a glass" disabled={amount === 0} onClick={() => set(amount - 1)}><Minus size={17}/></button>
        <button disabled={amount >= target} onClick={() => set(amount + 1, true)}><Plus size={16}/> Pour a glass</button>
      </div>
    </section>
  );
}
