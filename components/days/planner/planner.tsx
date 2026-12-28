'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MotionConfig } from 'framer-motion';
import { Plus, House, CalendarDays, Target, NotebookPen, BookOpen, Wallet, Image as Picture, StickyNote, History, Shapes, Settings, ChevronsRight, ChevronsLeft, Sprout, ClipboardCheck, Moon, Droplets, Smile, Trophy, ChartNoAxesColumn, type LucideIcon } from 'lucide-react';
import DaysView from '../days-view';
import { Garden } from './garden';
import { PlannerContext, Modal, usePlanner } from './context';
import { progress } from './model';
import { useSession, usePlan, type Session } from './session';
import { Agenda } from './agenda';
import { Sleep, Orchard, Breathe, LifeBalance, Consistency } from './wellbeing';
import { Collections } from './collections';
import { Library } from './library';
import { HabitRow } from './habits';

type Action = [string, string, LucideIcon];
const navigation: Action[] = [
  ['home','Home',House], ['calendar','Calendar',CalendarDays], ['goals','Goals',Target],
  ['journal','Journal',NotebookPen], ['library','Library',BookOpen], ['money','Money',Wallet],
  ['vision','Vision board',Picture], ['notes','Notes',StickyNote], ['days','Days',History], ['widgets','Widgets',Shapes],
];
const actions: Action[] = [
  ['task','Priority',ClipboardCheck], ['event','Event',CalendarDays], ['habit','Habit',Sprout], ['goal','Goal',Target],
  ['journal','Journal',NotebookPen], ['days','Day rating',History], ['book','Book',BookOpen],
  ['expense','Expense',Wallet], ['vision','Vision board',Picture], ['note','Note',StickyNote],
];
const widgets: Action[] = [
  ['habits','Habits',Sprout], ['water','Water',Droplets], ['mood','Mood',Smile],
  ['tasks','Top 3',ClipboardCheck], ['schedule','Schedule',CalendarDays],
  ['library','Bookshelf',BookOpen], ['sleep','Sleep',Moon], ['orchard','Orchard',Sprout],
  ['breathe','Breathe',Shapes], ['balance','Life balance',Target], ['consistency','Consistency',ChartNoAxesColumn],
  ...navigation.slice(2,-1).filter(([id]) => id !== 'library'),
];

function jump(id: string) {
  document.getElementById(id)?.scrollIntoView({block:'start'});
}

function Navigation() {
  const {open, panel, stats} = usePlanner();
  const [full, expand] = useState(false);
  const [current, set] = useState(() => location.hash.slice(1) || 'home');
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key==='Escape') expand(false); };
    window.addEventListener('keydown',key);
    return ()=>window.removeEventListener('keydown',key);
  },[]);
  function go(id:string) {
    expand(false);
    if (['calendar','widgets','progress','add','settings'].includes(id)) open(id);
    else { set(id); jump(id); }
  }
  const tool = ([id, label, Icon]:Action) => (
    <button key={id} title={label} aria-label={label} onClick={()=>go(id)} data-item={id}
      aria-current={(panel ?? current)===id?'location':undefined}>
      <i><Icon/></i>{full && label}
    </button>
  );
  return <>
    {full && <button aria-label="Collapse menu" className="rail-shade" onClick={()=>expand(false)}/>}
    <nav className="planner-rail" aria-label="Planner" data-expanded={full}>
      <button aria-label={full?'Collapse':'Expand'} aria-expanded={full} onClick={()=>expand(!full)}>
        <i>{full ? <ChevronsLeft/> : <ChevronsRight/>}</i>{full && 'Days'}
      </button>
      {tool(['add','Add',Plus])}
      {navigation.map(tool)}
      <span className="rail-space"/>
      {tool(['settings','Settings',Settings])}
      <button title="Progress" aria-label="Progress" onClick={()=>go('progress')}>
        <i className="level-ring" style={{background:`conic-gradient(var(--accent) ${100*stats.levelXP/stats.levelGoal}%, #ffffff20 0)`}}><span>{stats.level}</span></i>
        {full && 'Level'}
      </button>
    </nav>
  </>;
}

function Options() {
  const {open, close, panel, data, update, demo, stats} = usePlanner();
  const [name, rename] = useState(data.name);
  if (panel==='settings') return <Modal title="Settings">
    <form className="garden-settings" onSubmit={e=>{e.preventDefault();update(d=>({...d,name:name.trim()}));close();}}>
      <label>Greeting name<input value={name} maxLength={20} onChange={e=>rename(e.target.value)} placeholder="Your name"/></label>
      <label><input type="checkbox" checked={!data.sky} onChange={e=>update(d=>({...d,sky:e.target.checked?undefined:'day'}))}/> Match the sky to the time of day</label>
      <p>{demo?'Sample planner. Your changes stay in this browser.':'Your private planner saves to Days.'}</p>
      <button type="submit">Done</button>
    </form>
  </Modal>;
  if (panel==='progress') return <Modal title={`Level ${stats.level}`}>
    <p>{stats.xp} XP today · {stats.streak} day streak</p>
    <progress className="w-full mt-4" value={stats.levelXP} max={stats.levelGoal}/>
    <p>{stats.levelGoal-stats.levelXP} XP to the next level</p>
  </Modal>;
  if (panel==='widgets'||panel==='add') return <Modal title={panel==='add'?'Add to your planner':'Widgets'}>
    <div className="quick-options">
      {(panel==='add'?actions:widgets).map(([id,title,Icon])=><button key={id} onClick={()=>{
        if (panel==='add' && id!=='days') open(id); else {close();requestAnimationFrame(()=>jump(id));}
      }}><Icon size={18}/>{title}</button>)}
    </div>
  </Modal>;
  return null;
}

function LevelNotice({level}: {level:number}) {
  const best = useRef(level);
  const [reached, setReached] = useState<number>();
  useEffect(() => {
    if (level > best.current) {
      best.current = level;
      setReached(level);
    }
  }, [level]);
  useEffect(() => {
    if (!reached) return;
    const timeout = setTimeout(() => setReached(undefined), 3200);
    return () => clearTimeout(timeout);
  }, [reached]);
  if (!reached) return null;
  return <div role="status" className="level-notice"><Trophy size={18}/>
    <div>{reached === 10 ? 'A whole forest' : 'Your garden grew'}<p>Level {reached} unlocked</p></div>
  </div>;
}

function Dashboard({session, today}:{session:Session;today:string}) {
  const {data, update, error, flush} = usePlan(session);
  const [panel, open] = useState<string|null>(null);
  const close = useCallback(()=>open(null),[]);
  const stats = useMemo(()=>progress(data,today),[data,today]);
  useEffect(()=>{
    if (location.hash) requestAnimationFrame(()=>jump(location.hash.slice(1)));
  },[]);
  return <PlannerContext.Provider value={{data, update, stats, today, panel, open, close, demo: !session.key}}>
    <MotionConfig reducedMotion="user">
      <Navigation/>
      <div className="planner-grid">
        <Garden/>
        <HabitRow/>
        <Agenda/>
        <Library/><Sleep/>
        <Orchard/><Breathe/><LifeBalance/><Consistency/>
        <DaysView accessKey={session.key} todayKey={today}/><Collections/>
      </div>
      <Options key={panel}/>
      <LevelNotice level={stats.level}/>
      {error && <div className="save-warning" role="alert">{error}
        <button onClick={flush}>Retry</button>
        <a href={`data:application/json;charset=utf-8,${encodeURIComponent(JSON.stringify(data))}`} download="days.json">Export</a>
      </div>}
    </MotionConfig>
  </PlannerContext.Provider>;
}

export default function Planner() {
  const {session,today,error} = useSession();
  if (error) return <div className="planner-load">{error} <button onClick={()=>location.reload()}>Reload</button>
    <button onClick={()=>{localStorage.removeItem('days-key');location.reload();}}>Open sample planner</button>
  </div>;
  return session ? <Dashboard session={session} today={today}/> : <div className="planner-load" role="status"><Sprout size={36} aria-label="Opening Days"/></div>;
}
