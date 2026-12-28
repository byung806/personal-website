'use client';

import { memo, useEffect, useRef, useState } from 'react';
import { Flame, Moon, Sun, Sunrise, Sunset, Zap } from 'lucide-react';
import { Flower } from './flower';
import { usePlanner } from './context';
import type { Sky } from './model';
import s from './garden.module.css';

const skies = [
  ['dawn', Sunrise, 'Sunrise'], ['day', Sun, 'Daylight'],
  ['sunset', Sunset, 'Sunset'], ['night', Moon, 'Night'],
] as const;

const skyAt = (hour: number) => hour < 5 || hour >= 20 ? 'night' : hour < 8 ? 'dawn' : hour < 17 ? 'day' : 'sunset';

function Stars() {
  return <g className={s.stars}>
    {Array.from({length:108},(_,i)=><circle key={i} fill="white" cx={(i*331.71)%1200} cy={(i*i*7.13+41)%253}
      opacity={.25+(i*13%67)/100} r={.45+(i%11)*.093}/>)}
  </g>;
}

function SkyDetails() {
  return <>
    <defs>
      <radialGradient id="sunlight"><stop stopColor="#fffce9"/><stop offset="1" stopColor="#ffe989"/></radialGradient>
      <radialGradient id="mist"><stop stopColor="#fff2be" stopOpacity=".58"/><stop offset="1" stopColor="#ffdd9f" stopOpacity="0"/></radialGradient>
      <linearGradient id="cloud" x2="0" y2="1"><stop stopColor="white"/><stop offset="1" stopColor="#f3f7ff" stopOpacity=".37"/></linearGradient>
      <path id="cloud-shape" fill="url(#cloud)" d="M0 0a14 14 0 0 1 14-14 22 22 0 0 1 34-14 32 32 0 0 1 58-1 21 21 0 0 1 33 16A14 14 0 0 1 139 13H13Q1 13 0 0"/>
    </defs>
    <Stars/>
    <g className={s.clouds}>
      <use href="#cloud-shape" x="-22" y="208"/>
      <use href="#cloud-shape" x="488" y="196"/>
      <use href="#cloud-shape" x="1140" y="165"/>
    </g>
    <g className={s.sun}>
      <circle r="245" fill="url(#mist)"/>
      {Array.from({length:21},(_,i)=>
        <path key={i} d="M-2 24L-7 209L8 209L2 24Z" fill="url(#mist)" opacity=".63" transform={`rotate(${i*360/21}) scale(1 ${.75+i%3*.16})`}/>)}
      <circle r="30" fill="url(#sunlight)" style={{filter:'drop-shadow(0 0 18px #ffdf8b)'}}/>
    </g>
    <g className={s.moon}>
      <circle r="30" fill="#f9f9ff" style={{filter:'drop-shadow(0 0 23px #c1ccff)'}}/>
      <g fill="#dddef1" opacity=".56"><circle cx="8" cy="6" r="9"/><circle cx="-10" cy="-6" r="6"/><circle cx="-6" cy="15" r="4"/><circle cx="14" cy="-14" r="4"/></g>
    </g>
    <g className={s.daylight}>
      <g className={s.balloon}>
        <path fill="#fff0d2" d="M-6 24Q-22 2-22-9A22 22 0 0 1 22-9Q22 2 6 24Z"/>
        <path fill="#d75e50" d="M-4 24Q-28-26 0-31Q-11-22 0 24Q11-22 0-31Q28-26 4 24"/>
        <path fill="#467e80" d="M-22-10Q0-1 22-10L21-2Q0 5-21-2Z"/>
        <path stroke="#87634d" fill="none" strokeWidth="1.5" d="M-5 22L-4 33H4L5 22"/>
        <rect x="-5" y="30" width="10" height="9" rx="2" fill="#94684b"/>
      </g>
    </g>
    <g className={s.birds}><path fill="none" d="M0 0q3-4 7 0q4-4 7 0m11 6q3-4 6 0q3-4 6 0m-52 6q2-3 5 0q3-3 5 0" stroke="#475362" opacity=".7" strokeWidth="1.7"/></g>
  </>;
}

function Lakeside() {
  return <>
    <defs>
      <linearGradient id="watercolor" x2="0" y2="1"><stop stopColor="var(--lake)"/><stop offset="1" stopColor="var(--deep)"/></linearGradient>
      <linearGradient id="field" x2="0" y2="1"><stop stopColor="var(--near)"/><stop offset="1" stopColor="var(--field)"/></linearGradient>
      <path id="pine" d="M0 0l-17 0 10-17h-6l9-15h-5l9-18 9 18h-5l9 15H7L17 0Z"/>
    </defs>
    <path d="M0 232C222 229 220 256 454 244Q635 232 822 277H0Z" fill="var(--far)"/>
    <path fill="url(#watercolor)" d="M0 276H1200V386H0Z"/>
    <g className={s.glints} fill="white">
      {Array.from({length:22},(_,i)=><rect key={i} y={278+i*3} x={Math.sin(i*56)*16} width={8+i*9%18} height={1+i%2*.8} opacity={.3+i%5*.11} rx="2"/>)}
    </g>
    <g className={s.boat}>
      <path d="M-13 0H13L8 6H-7Z" fill="var(--roof)"/>
      <path d="M0-21V-1H11Z" fill="white"/><path d="M-2-16V-1H-11Z" fill="#fff" opacity=".68"/>
    </g>
    <g fill="var(--hill)">
      <path d="M0 298C224 275 342 338 537 339C685 341 758 298 947 307L1200 295V417H0Z"/>
      {[42,83,125,182,256,291,815,849,881,1073,1115,1151].map((x,i)=>
        <use key={x} href="#pine" transform={`translate(${x} ${x<300?300+x/17:318-(x-850)/16}) scale(${[1.13,.72,.95,.82][i%4]})`}/>)}
    </g>
    <g transform="translate(956 308)">
      <circle cy="-13" r="86" fill="url(#mist)" className={s.lit}/>
      <path d="M-19-24H19V0H-19Z" fill="var(--house)"/>
      <path d="M-25-22L0-45L26-22ZM11-29V-45H18V-27" fill="var(--roof)"/>
      <path fill="var(--door)" d="M4 0V-17H13V0Z"/><rect x="-13" y="-17" width="9" height="9" fill="var(--window)"/>
      {[0,1,2].map(i=><circle className={s.smoke} style={{animationDelay:`-${i*1.4}s`}} key={i} cx="15" cy="-47" r="3.2" fill="white"/>)}
    </g>
    <path fill="url(#field)" d="M0 350C273 340 327 366 611 371S1009 378 1200 392V450H0Z"/>
    <g fill="none" stroke="#f4ffdf" opacity=".15" strokeWidth="1.4">
      {Array.from({length:46},(_,i)=><path key={i} transform={`translate(${(i*71.45)%1200} ${365+i*71%54+i%2*12+i/2})`} d="M0 0l-4-8m7 8 1-11m3 11l4-7"/>)}
    </g>
  </>;
}

function Lights() {
  return <g className={s.lit}>
    {[[499,68],[455,170],[565,115],[790,160],[905,226],[682,256]].map(([x,y],i)=>
      <g key={x} transform={`translate(${x} ${y}) scale(${[.81,1,.82,.7,.42,.55][i]})`}>
        <g className={s.lantern} style={{animationDelay:`-${i*3.3}s`}}>
          <circle r="30" fill="url(#mist)"/><path fill="#ffcc90" d="M-7 8L-5-9H5L7 8Q0 11-7 8"/>
          <path d="M-3 8L-2-9H2L3 8" fill="#ffe2ab"/><ellipse cy="8" rx="6" ry="1.5" fill="#fff2cc"/>
        </g>
      </g>
    )}
    {Array.from({length:14},(_,i)=>
      <circle className={s.firefly} key={i} style={{animationDelay:`-${i*1.33}s`}} cx={(i*229.52+135)%1200} cy={272+i*41%104} r={1.5+i%3*.4} fill="#fff7bb"/>)}
  </g>;
}

const Landscape = memo(function Landscape() {
  const sky = useRef<SVGSVGElement>(null);
  useEffect(() => {
    // The landscape fills a taller frame on phones. Keep the sun and moon circular.
    const resize = new ResizeObserver(([{contentRect: {width, height}}]) => {
      if (width) sky.current?.style.setProperty('--round', String(height * 1200 / (width * 440)));
    });
    resize.observe(sky.current!);
    return () => resize.disconnect();
  }, []);
  return <svg ref={sky} viewBox="0 0 1200 440" className={s.landscape} aria-hidden preserveAspectRatio="none">
    <SkyDetails/><Lakeside/><Lights/>
  </svg>;
});

export function Garden() {
  const {data, update, stats, today, open} = usePlanner();
  const [hour, setHour] = useState(() => new Date().getHours());
  const root = useRef<HTMLElement>(null);
  useEffect(() => {
    const timer = setInterval(() => setHour(new Date().getHours()), 60000);
    const observer = new IntersectionObserver(([entry]) => {
      root.current?.classList.toggle(s.paused, !entry.isIntersecting);
    });
    observer.observe(root.current!);
    return () => { clearInterval(timer); observer.disconnect(); };
  }, []);
  const sky: Sky = data.sky ?? skyAt(hour);
  const greeting = sky === 'dawn' || (sky === 'day' && (data.sky || hour<12)) ? 'morning' : sky === 'night' ? 'evening' : 'afternoon';
  const day = data.days[today];
  const complete = data.habits.filter(h=>day?.values[h.id] >= h.target).length;
  const date = new Date(today+'T12:00:00').toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long'});
  return <section className={s.garden} data-sky={sky} id="home" ref={root} aria-label="Habit garden">
    <Landscape/>
    <div className={s.flowers} aria-hidden>
      {data.habits.map((h,i) => <div key={h.id} style={{
        bottom: `${19.5 - i/data.habits.length*10 - [0,3,1,4,1.5][i%5]}%`,
        left:`${(i+.5)*100/data.habits.length}%`,
        width:`${Math.min(6.5,106/data.habits.length)}%`,
        animationDelay: `-${i*1.7}s`,
      }}>
        <Flower index={i} color={h.color} progress={Math.min(1,(day?.values[h.id] || 0)/h.target)} className={s.plant}/>
      </div>)}
    </div>
    <div className={s.title}>
      <h1>Good {greeting}{data.name ? ', '+data.name : ''}</h1>
      <p>{date}. {complete} of {data.habits.length} in bloom.</p>
    </div>
    <div className={s.controls}>
      <button className={s.stats} onClick={()=>open('progress')} aria-label="View progress">
        <span><Flame/>{stats.streak} {stats.streak===1?'day':'days'}</span>
        <span><Zap/>{stats.xp} XP today</span>
      </button>
      <div className={s.switcher} role="group" aria-label="Time of day">
        {skies.map(([value, Icon, label])=>
          <button key={value} aria-label={label} title={label} aria-pressed={sky===value}
            onClick={()=>update(d=>({...d,sky:value}))}><Icon/></button>)}
      </div>
    </div>
  </section>;
}
