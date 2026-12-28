'use client';

import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from 'react';
import {
  Activity, BatteryMedium, BookOpen, Brain, Check, Droplets, Dumbbell, Ellipsis, Flame, Heart,
  Languages, Laptop, Minus, Moon, NotebookPen, Pause, Phone, PiggyBank, Play, Plus, Sparkles,
  Sprout, Trash2, type LucideIcon,
} from 'lucide-react';
import { Modal, usePlanner } from './context';
import { Flower } from './flower';
import type { Habit } from './habit-model';
import { adjusted, streakFor, type Daily, type PlannerData } from './model';
import { Water } from './water';
import s from './habits.module.css';

const icons: Record<string, LucideIcon> = {
  sprout: Sprout, heart: Heart, water: Droplets, gym: Dumbbell, sleep: Moon, meditation: Brain,
  read: BookOpen, focus: Laptop, care: Sparkles, save: PiggyBank, phone: Phone, steps: Activity,
  journal: NotebookPen, language: Languages,
};
const colors = ['#94cdf7', '#a7a7f6', '#eaa3ce', '#f187ac', '#f69b88', '#ffbcaa', '#edb58a', '#e2bf83', '#b1d399', '#88ceb9'];
const linked = ['water', 'sleep', 'read', 'meditation', 'journal'];
const units = ['minutes', 'hours', 'times', 'pages', 'steps', 'glasses', 'reps', 'miles', 'km'];
const number = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });
const tint = (color: string) => ({ '--tint': color } as CSSProperties);

function minutes(value: number) {
  if (value > 0 && value % 60 === 0) return value / 60 + 'h';
  return number.format(value) + 'm';
}

function caption({ target, unit }: Habit, value: number, running: boolean) {
  const done = value >= target;
  if (!unit) return done ? 'Done' : 'Not yet';
  if (unit === 'minutes') {
    if (done) return minutes(value);
    const seconds = Math.floor(value * 60);
    const clock = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
    return `${running || seconds % 60 ? clock : minutes(value)} / ${minutes(target)}`;
  }
  return `${number.format(value)}${done ? '' : ' / ' + number.format(target)} ${unit}`;
}

// Persist just the start time. Focus changes, sleeping tabs and reloads all use the same clock.
function stopTimer(data: PlannerData, now: number) {
  const { timer } = data;
  if (!timer) return data;
  const habit = data.habits.find(h => h.id === timer.id);
  const stopped = { ...data, timer: undefined };
  if (!habit) return stopped;
  const midnight = new Date(timer.date + 'T00:00:00');
  midnight.setDate(midnight.getDate() + 1);
  const elapsed = Math.max(0, Math.min(now, midnight.getTime()) - timer.started) / 60000;
  const previous = data.days[timer.date]?.values[timer.id] || 0;
  return adjusted(stopped, timer.date, timer.id, Math.min(habit.target, previous + elapsed));
}

function HabitCard({ habit, index, streak, saved }: { habit: Habit; index: number; streak: number; saved: number }) {
  const { data, update, today, open } = usePlanner();
  const { id, title, color, target, unit } = habit;
  const Icon = icons[habit.icon] ?? Sprout;
  const timer = data.timer?.id === id ? data.timer : undefined;
  const [elapsed, setElapsed] = useState(0);
  const [reward, setReward] = useState(false);
  const done = saved >= target;
  const wasDone = useRef(done);
  const prior = useRef(0);
  const value = timer ? Math.min(target, saved + elapsed) : saved;
  const progress = Math.min(value / target, 1);
  const canPlay = !done && id !== 'water';
  const timed = unit === 'minutes';
  const label = caption(habit, value, !!timer);

  useEffect(() => {
    if (wasDone.current !== done) setReward(done);
    wasDone.current = done;
  }, [done]);

  useEffect(() => {
    if (!timer) return;
    function tick() {
      if (!timer) return;
      const now = Date.now();
      const minutes = Math.max(0, now - timer.started) / 60000;
      if (timer.date !== today || minutes + saved >= target) {
        update(d => d.timer?.id === id && d.timer.started === timer.started ? stopTimer(d, now) : d);
      } else setElapsed(minutes);
    }
    tick();
    const interval = window.setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [id, timer, saved, target, today, update]);

  function toggle() {
    if (!done) prior.current = value;
    const next = done ? (prior.current < target ? prior.current : 0) : target;
    update(d => adjusted(d.timer?.id === id ? { ...d, timer: undefined } : d, today, id, next));
  }

  function play() {
    if (!timed) {
      open('log-habit:' + id);
      return;
    }
    const now = Date.now();
    setElapsed(0);
    update(d => ({
      ...stopTimer(d, now),
      timer: d.timer?.id === id ? undefined : { id, date: today, started: now },
    }));
  }

  function edit() {
    const now = Date.now();
    if (timer) update(d => stopTimer(d, now));
    open('edit-habit:' + id);
  }

  return (
    <div className={s.tile} style={tint(color)} data-done={done} data-controls={canPlay}>
      <svg className={s.fill} aria-hidden viewBox="0 0 150 154" preserveAspectRatio="none"
        style={{ transform: `translateY(${(1 - progress) * 100}%)` }}>
        <path fill="currentColor" d="M0 3 Q20 -1 36 2 T76 3 T113 2 T150 3 V154 H0Z"/>
      </svg>
      <button className={s.checkoff} onClick={toggle} aria-pressed={done} title={title}>
        <span className={s.tileTop}>
          <span className={s.dial}>
            <svg viewBox="0 0 40 40" fill="none" stroke="currentColor" strokeWidth="2.6" aria-hidden>
              <circle opacity=".22" cx="20" cy="20" r="18"/>
              <circle cx="20" cy="20" r="18" pathLength="100" strokeDasharray="100"
                strokeLinecap="round" transform="rotate(-90 20 20)" strokeDashoffset={100 - progress * 100}/>
            </svg>
            {done ? <Check size={16} strokeWidth={2.4}/> : <Icon size={16} strokeWidth={1.7}/>}
          </span>
          {streak > 1 && <span className={s.streak} title={`${streak} day streak`}>
            <Flame size={13} fill="currentColor" fillOpacity=".24"/>{id === 'call' && streak >= 7 ? Math.floor(streak / 7) + 'w' : streak}
          </span>}
        </span>
        <span className={s.tileBottom}>
          <span className={s.name}>{title}</span>
          <span className={s.caption}>{label}</span>
        </span>
        <Flower className={s.flower} index={index} color={color} progress={progress}/>
        {reward && <span aria-hidden className={s.reward} onAnimationEnd={() => setReward(false)}>+{habit.xp} XP</span>}
      </button>
      <div className={s.controls}>
        <button className={s.edit} onClick={edit} aria-label={'Edit ' + title}><Ellipsis size={16}/></button>
        {canPlay && <button onClick={play} className={s.play} data-playing={!!timer}
          aria-label={(timed ? timer ? 'Pause ' : 'Start ' : 'Log ') + title}>
          {timer ? <Pause size={13} fill="currentColor"/> : <Play size={13} fill="currentColor"/>}
        </button>}
      </div>
    </div>
  );
}

function HabitEditor({ habit }: { habit?: Habit }) {
  const { data, today, update, close } = usePlanner();
  const [color, setColor] = useState(habit?.color ?? colors[1]);
  const [icon, setIcon] = useState(habit?.icon ?? 'sprout');
  const [unit, setUnit] = useState(habit?.unit ?? '');
  const [confirm, setConfirm] = useState(false);
  const fixed = !!habit && linked.includes(habit.id);
  const original = habit ? data.days[today]?.values[habit.id] || 0 : 0;
  const max = habit?.id === 'sleep' ? 12 : habit?.id === 'water' ? 99 : 999999;
  const step = unit === 'hours' ? .25 : unit === 'minutes' ? .01 : 1;

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const title = String(fields.get('title')).trim();
    if (!title) return;
    const target = unit ? Number(fields.get('target')) : 1;
    const entry: Habit = { id: habit?.id ?? crypto.randomUUID(), title, color, icon, unit, target, xp: habit?.xp ?? 10 };
    update(d => {
      if (!habit) return { ...d, habits: [...d.habits, entry] };
      const edited = { ...d, habits: d.habits.map(h => h.id === entry.id ? entry : h) };
      const next = unit ? Number(fields.get('value')) : fields.has('done') ? 1 : 0;
      const amount = habit.id === 'water' ? Math.min(target, next) : next;
      return amount === original ? edited : adjusted(edited, today, entry.id, amount);
    });
    close();
  }

  function remove() {
    if (!habit || fixed) return;
    update(d => ({ ...d, habits: d.habits.filter(h => h.id !== habit.id) }));
    close();
  }

  return (
    <Modal title={habit ? 'Edit habit' : 'Plant a habit'}>
      <form className={s.editor} onSubmit={save} style={tint(color)}>
        <label>Habit name<input required name="title" pattern=".*\S.*" maxLength={48} defaultValue={habit?.title} placeholder="Evening walk"/></label>
        <div className={s.fields}>
          <label>Track by
            <select disabled={fixed} value={unit} onChange={e => setUnit(e.target.value)}>
              <option value="">Checkoff</option>
              {units.map(u => <option key={u} value={u}>{u === 'minutes' ? 'Minutes · timer' : u[0].toUpperCase() + u.slice(1)}</option>)}
            </select>
          </label>
          {unit && <label>Daily goal<input key={unit} required name="target" type="number" min={step} max={max} step={step}
            defaultValue={unit === habit?.unit ? habit.target : unit === 'minutes' ? 15 : 1}/></label>}
          {habit && <label>Today
            {unit ? <input key={unit} required name="value" type="number" min={0} max={max} step="any"
              defaultValue={unit === habit.unit ? +original.toFixed(3) : 0}/>
              : <span className={s.done}><input name="done" type="checkbox" defaultChecked={original >= habit.target}/>Done</span>}
          </label>}
        </div>
        <fieldset><legend>Flower color</legend>
          <div className={s.colors}>
            {colors.map((c, index) => <button key={c} type="button" style={{ backgroundColor: c }}
              aria-label={['Blue', 'Lavender', 'Mauve', 'Pink', 'Coral', 'Peach', 'Apricot', 'Gold', 'Green', 'Mint'][index]}
              aria-pressed={color === c} onClick={() => setColor(c)}>{color === c && <Check size={16}/>}</button>)}
          </div>
        </fieldset>
        <fieldset><legend>Icon</legend>
          <div className={s.icons}>
            {Object.entries(icons).map(([key, Icon]) => (
              <button key={key} type="button" aria-label={key + ' icon'} aria-pressed={icon === key} onClick={() => setIcon(key)}>
                <Icon size={18}/>
              </button>
            ))}
          </div>
        </fieldset>
        {confirm ? (
          <div className={s.actions}>
            <button type="button" onClick={() => setConfirm(false)}>Keep habit</button>
            <button type="button" className={s.remove} onClick={remove}>Delete habit</button>
          </div>
        ) : (
          <div className={s.actions}>
            {habit && !fixed && <button type="button" className={s.remove} onClick={() => setConfirm(true)}><Trash2 size={16}/> Delete</button>}
            <button type="submit" className={s.save}>{habit ? 'Save changes' : 'Plant habit'}</button>
          </div>
        )}
      </form>
    </Modal>
  );
}

function LogHabit({ habit }: { habit: Habit }) {
  const { data, today, update, close, open } = usePlanner();
  const { id, title, unit, target, color } = habit;
  const [value, setValue] = useState(String(data.days[today]?.values[id] || 0));
  const number = Number(value);
  const step = unit === 'hours' ? .25 : unit === 'steps' ? 100 : 1;
  const max = id === 'sleep' ? 12 : 999999;

  return (
    <Modal title={title}>
      <form className={s.editor} style={tint(color)} onSubmit={e => {
        e.preventDefault();
        update(d => adjusted(d, today, id, unit ? number : 1));
        close();
      }}>
        <Flower className={s.preview} index={data.habits.indexOf(habit)} color={color} progress={unit ? Math.min(number / target, 1) : 1}/>
        {unit && <>
          <label className={s.logLabel} htmlFor="habit-value">{caption(habit, number, false)} today</label>
          <div className={s.stepper}>
            <button type="button" aria-label={'Remove ' + step} onClick={() => setValue(String(Math.max(0, number - step)))}><Minus size={16}/></button>
            <input id="habit-value" required type="number" min="0" max={max} step="any" value={value} onChange={e => setValue(e.target.value)}/>
            <button type="button" aria-label={'Add ' + step} onClick={() => setValue(String(Math.min(max, number + step)))}><Plus size={16}/></button>
          </div>
          <input type="range" min="0" max={target} step={unit === 'hours' ? .25 : 1} value={Math.min(target, number)}
            aria-label={title + ' progress'} onChange={e => setValue(e.target.value)}/>
        </>}
        <div className={s.actions}>
          <button type="button" onClick={() => open('edit-habit:' + id)}>Edit habit</button>
          <button type="submit" className={s.save}>{unit ? 'Save progress' : 'Mark done'}</button>
        </div>
      </form>
    </Modal>
  );
}

const moods = [['😞', 'Rough'], ['🙁', 'Low'], ['😐', 'Okay'], ['🙂', 'Good'], ['😁', 'Great']];

function Mood() {
  const { data, today, update } = usePlanner();
  const { mood, energy = 50 } = data.days[today] ?? {};
  function set(patch: Partial<Daily>) {
    update(d => ({ ...d, days: { ...d.days, [today]: { ...d.days[today], values: d.days[today]?.values ?? {}, ...patch } } }));
  }

  return (
    <section id="mood" className={`widget ${s.mood}`}>
      <h2>How do you feel?</h2>
      <div className={s.faces}>
        {moods.map(([emoji, label], i) => (
          <button key={label} aria-pressed={mood === i + 1} onClick={() => set({ mood: mood === i + 1 ? undefined : i + 1 })}>
            <span aria-hidden>{emoji}</span>{label}
          </button>
        ))}
      </div>
      <label className={s.energy}><BatteryMedium size={16}/>How’s your energy?
        <input type="range" min="0" max="100" value={energy} style={{ '--energy': energy + '%' } as CSSProperties}
          onChange={e => set({ energy: Number(e.target.value) })}/>
      </label>
    </section>
  );
}

export function HabitRow() {
  const { data, today, open, panel } = usePlanner();
  const { habits, days } = data;
  const values = days[today]?.values ?? {};
  const completed = habits.filter(h => values[h.id] >= h.target);
  const [mode, id] = panel?.split(':') ?? [];
  const selected = habits.find(h => h.id === id);
  const add = () => open('habit');
  const rest = (n: number) => n - habits.length % n;

  return (
    <>
      <section className={`widget wide ${s.habits}`} id="habits">
        <div className={s.heading}>
          <div><h2>Habits</h2><p className={s.note} aria-live="polite">{completed.length} of {habits.length} done</p></div>
          <div className={s.strip} aria-hidden>
            {habits.map(h => <span key={h.id} style={tint(h.color)} data-bloom={values[h.id] >= h.target}/>)}
          </div>
          <button className="round-action" aria-label="Add habit" onClick={add}><Plus size={17}/></button>
        </div>
        <div className={s.grid}>
          {habits.map((habit, index) => (
            <HabitCard key={today + habit.id} habit={habit} index={index} saved={values[habit.id] || 0}
              streak={streakFor(days, today, habit)}/>
          ))}
          <button className={s.plant} onClick={add}
            style={{ '--five': rest(5), '--four': rest(4), '--three': rest(3), '--two': rest(2) } as CSSProperties}>
            <Sprout size={19}/>Plant another
          </button>
        </div>
      </section>
      <div className={s.side}><Water/><Mood/></div>
      {mode === 'habit' && <HabitEditor/>}
      {mode === 'edit-habit' && selected && <HabitEditor habit={selected}/>}
      {mode === 'log-habit' && selected && <LogHabit habit={selected}/>}
    </>
  );
}
