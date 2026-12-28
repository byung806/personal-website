'use client';

import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { Check, ChevronLeft, ChevronRight, GripVertical, Pencil, Plus, Trash2 } from 'lucide-react';
import { dayKey } from '@/lib/days';
import { Modal, usePlanner } from './context';
import {
  dateLabel, eventColors, monday, moveDay, onDay, putItem, taskCounts,
  type EventItem, type Priority,
} from './agenda-model';
import s from './agenda.module.css';

const DAY = 1440;
const HOURS = Array.from({ length: 24 }, (_, i) => i);
const clamp = (n: number, low: number, high: number) => Math.min(high, Math.max(low, n));
const percent = (n: number) => (n * 100) + '%';
const clock = (minute: number) => {
  const h = Math.floor(minute / 60) % 24, m = minute % 60;
  return (h % 12 || 12) + (m ? ':' + String(m).padStart(2, '0') : '') + (h < 12 ? ' am' : ' pm');
};
const timeInput = (n: number) => [Math.floor(n / 60) % 24, n % 60].map(v => String(v).padStart(2, '0')).join(':');
const minutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
const range = (event: EventItem) => event.kind === 'all' ? 'All day' : clock(event.start) + ' – ' + clock(event.end);
const eventsOn = (events: EventItem[], day: string) => events.filter(e => e.day === day).sort((a, b) => a.start - b.start);
const newEvent = (day: string, start = 540, kind: EventItem['kind'] = 'event'): EventItem =>
  ({ day, id: '', title: '', kind, start, end: Math.min(DAY, start + 60), color: eventColors.Personal });

function useClock() {
  const [minute, setMinute] = useState(0);
  useEffect(() => {
    const tick = () => {
      const now = new Date();
      setMinute(now.getHours() * 60 + now.getMinutes());
    };
    tick();
    const id = window.setInterval(tick, 30000);
    return () => window.clearInterval(id);
  }, []);
  return minute;
}

function TopThree() {
  const { data, today, update, panel, open, close } = usePlanner();
  const [focus, setFocus] = useState<number | null>(null);
  const [drag, setDrag] = useState<number | null>(null);
  const tasks = data.agenda.tasks[today] ?? [];
  const { total, done } = taskCounts(data.agenda, today);
  const upcoming = tasks.findIndex(t => !t.done);

  function change(next: Priority[]) {
    update(d => ({ ...d, agenda: { ...d.agenda, tasks: { ...d.agenda.tasks, [today]: next } } }));
  }
  function reorder(from: number, to: number) {
    if (to < 0 || to >= total || from === to) return;
    const next = tasks.slice();
    next.splice(to, 0, next.splice(from, 1)[0]);
    change(next);
  }
  function edit(index: number) {
    setFocus(index);
    open('task');
  }
  const dismiss = () => { setFocus(null); close(); };
  return (
    <section id="tasks" className={'widget ' + s.priorities}>
      <div className={s.header}>
        <div>
          <h2>Top 3 today</h2>
          <p aria-live="polite">{total ? done === total ? 'All done' : done + ' done, ' + (total - done) + ' to go' : 'What matters most?'}</p>
        </div>
        <svg aria-hidden="true" width="46" height="32" viewBox="0 0 46 32" className={s.sun}>
          <path d="M12 25a11 11 0 0 1 22 0Z" fill="currentColor" />
          <g stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            {Array.from({ length: 11 }, (_, i) => <path key={i} d="M23 6V10" transform={`rotate(${i * 17 - 85} 23 25)`} />)}
            <path d="M2 26H44" opacity=".64" />
          </g>
        </svg>
      </div>
      <ol className={s.prioritiesList}>
        {[0, 1, 2].map(i => {
          const task = tasks[i];
          return (
            <li key={task?.id ?? i} data-priority={i} data-active={i === upcoming} data-drag={drag === i}>
              <button className={s.checkTask} onClick={() => task ?
                change(tasks.map(t => t === task ? { ...t, done: !t.done } : t)) : edit(i)}
                aria-pressed={task?.done} aria-label={task?.title ?? 'Add priority ' + (i + 1)}>
                <span className={task?.done ? s.checked : ''}>{task?.done ? <Check size={17} strokeWidth={2.6}/> : i + 1}</span>
                {task ? <span className={task.done ? s.crossed : ''}>{task.title}</span> : <span className={s.placeholder}>Add a priority</span>}
              </button>
              {task && <div className={s.taskActions}>
                <button onClick={() => edit(i)} aria-label={'Edit ' + task.title}><Pencil size={14}/></button>
                <button className={s.handle} aria-label={'Reorder ' + task.title} title="Drag or use the up and down arrows"
                  onKeyDown={e => {
                    if (!['ArrowUp', 'ArrowDown'].includes(e.key)) return;
                    e.preventDefault();
                    reorder(i, i + (e.key === 'ArrowUp' ? -1 : 1));
                  }}
                  onPointerDown={e => {
                    e.currentTarget.setPointerCapture(e.pointerId);
                    setDrag(i);
                  }}
                  onPointerUp={e => {
                    const target = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-priority]');
                    if (target) reorder(i, Number(target.dataset.priority));
                    setDrag(null);
                  }}
                  onPointerCancel={() => setDrag(null)}><GripVertical size={16}/></button>
              </div>}
            </li>
          );
        })}
      </ol>
      {panel === 'task' && <Modal title="Top 3 today" onClose={dismiss}>
        <form className={s.form} onSubmit={e => {
          e.preventDefault();
          const values = new FormData(e.currentTarget);
          const next = [0, 1, 2].flatMap(i => {
            const title = String(values.get('task' + i)).trim();
            return title ? [{ id: tasks[i]?.id ?? crypto.randomUUID(), title, done: values.has('done' + i) }] : [];
          });
          change(next);
          dismiss();
        }}>
          {[0, 1, 2].map(i => <div className={s.taskField} key={i}>
            <input type="checkbox" name={'done' + i} aria-label={'Priority ' + (i + 1) + ' done'} defaultChecked={tasks[i]?.done}/>
            <input name={'task' + i} maxLength={160} aria-label={'Priority ' + (i + 1)} placeholder={'Priority ' + (i + 1)}
              autoFocus={i === (focus ?? total % 3)} defaultValue={tasks[i]?.title} />
            <button type="button" className="round-action" aria-label={'Clear priority ' + (i + 1)} onClick={e => {
              const form = e.currentTarget.form!;
              (form.elements.namedItem('task' + i) as HTMLInputElement).value = '';
              (form.elements.namedItem('done' + i) as HTMLInputElement).checked = false;
            }}><Trash2 size={15}/></button>
          </div>)}
          <button className={s.primary}>Save priorities</button>
        </form>
      </Modal>}
    </section>
  );
}

function Landscape() {
  return (
    <svg viewBox="0 0 780 310" preserveAspectRatio="none" className={s.landscape} aria-hidden="true">
      <defs>
        <linearGradient id="agenda-far">
          <stop stopColor="#9bbf91"/><stop offset=".4" stopColor="#aed5a3"/><stop offset=".59" stopColor="#c3be96"/>
          <stop offset=".72" stopColor="#755575"/><stop offset="1" stopColor="#242e51"/>
        </linearGradient>
        <linearGradient id="agenda-near">
          <stop stopColor="#518955"/><stop offset=".39" stopColor="#65a060"/><stop offset=".58" stopColor="#517c4a"/>
          <stop offset=".73" stopColor="#243a40"/><stop offset="1" stopColor="#19283e"/>
        </linearGradient>
      </defs>
      {Array.from({length: 52}, (_, i) => (
        <circle key={i} cx={552 + (i * 37 + i * i * 11) % 228} cy={15 + (i * 47 + i * i * 7) % 221}
          r={i % 7 ? .7 : 1.3} opacity={.24 + (i % 6) / 10} fill="#fff"/>
      ))}
      <path d="M16 109C123 109 174 54 267 54S439 109 523 109" fill="none" stroke="#fff" strokeWidth="1.3" strokeDasharray="2 5" opacity=".58"/>
      <path d="M0 258C56 258 105 239 175 246S259 254 306 254S418 269 474 265S522 251 590 251S710 241 780 246V310H0Z" fill="url(#agenda-far)"/>
      <path d="M0 277C64 287 144 280 195 282S327 287 413 272S521 279 623 273S722 278 780 276V310H0Z" fill="url(#agenda-near)"/>
    </svg>
  );
}

// Place labels in the first free lane. Keep an event's left edge aligned with its start time.
function arrangeEvents(events: EventItem[], width: number, position: (minute: number) => number) {
  const edges = [0, 0, 0];
  return events.map(event => {
    const size = clamp(28 + event.title.length * 6.6 + (event.kind === 'task' ? 24 : 0), 88, Math.min(156, width * .48));
    const left = clamp(position(event.start) * width, 12, width - size - 12);
    const row = edges.findIndex(edge => edge <= left);
    if (row >= 0) edges[row] = left + size + 6;
    return { event, size, left, row };
  });
}

type Edit = (event: EventItem) => void;
function Schedule({ now, edit, save }: { now: number; edit: Edit; save: Edit }) {
  const { today, data, open } = usePlanner();
  const parent = useRef<HTMLElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(entry.target.clientWidth));
    observer.observe(parent.current!);
    return () => observer.disconnect();
  }, []);

  const events = eventsOn(data.agenda.events, today);
  const active = events.filter(e => !e.done && e.kind !== 'all' && e.end > now);
  const subtitle = !events.length ? 'A clear day' : !active.length ? 'Nothing else today' :
    active[0].start > now ? 'Free until ' + clock(active[0].start) : 'Now · ' + active[0].title;
  const start = Math.min(330, ...events.filter(e => e.kind !== 'all').map(e => Math.max(0, e.start - 30)));
  const position = (minute: number) => .026 + .948 * clamp((minute - start) / (DAY - start), 0, 1);
  const x = position(now);
  const dots = width ? arrangeEvents(events, width, position) : [];
  const more = dots.filter(item => item.row < 0).length;
  const openDay = () => open('calendar-day');
  const daytime = now >= 360 && now < 1080;
  return (
    <section id="schedule" className={'widget wide ' + s.schedule} ref={parent}>
      <Landscape/>
      <div className={s.header}>
        <div>
          <h2>Today’s schedule</h2><p>{subtitle}</p>
        </div>
        <button onClick={openDay} className={s.openDay}>Open day</button>
        <button onClick={() => edit(newEvent(today))} aria-label="Add event" className={s.add}><Plus size={18}/></button>
      </div>
      <span aria-hidden="true" data-night={!daytime} className={s.now}
        style={{ left: percent(x), top: percent(.35 - .175 * Math.sin(Math.PI * clamp((x - .02) / .65, 0, 1)) ** 2) }}/>
      {dots.map(({ event, row, size, left }) => row < 0 ? null :
        <div key={event.id} className={s.bubble} style={{ left, top: (26 + row * 18.8) + '%', width: size }}>
          {event.kind === 'task' && <button className={s.toggle} aria-pressed={!!event.done}
            aria-label={'Complete ' + event.title} onClick={() => save({ ...event, done: !event.done })}>
            {event.done && <Check size={12}/>}
          </button>}
          <button onClick={() => edit(event)} title={event.title + ' · ' + range(event)} className={s.bubbleBody}>
            <span className={event.done ? s.crossed : ''}>{event.title}</span>
            <small>{event.kind === 'all' ? 'All day' : clock(event.start)}</small>
          </button>
          {event.kind !== 'all' && <i style={{ background: event.color, width: Math.max(7, (event.end - event.start) * width / (DAY - start)) }}/>}
        </div>
      )}
      {more > 0 && <button className={s.more} onClick={openDay}>+{more} more</button>}
      {HOURS.filter(h => h * 60 > start + 55 && h % (width < 400 && start < 240 ? 4 : 3) === 0).map(h =>
        <span key={h} className={s.tick} style={{ left: percent(position(h * 60)) }}>{h === 12 ? 'Noon' : clock(h * 60)}</span>)}
    </section>
  );
}

function EventEditor({ draft, save, remove, cancel }: {
  draft: EventItem; save: Edit; remove: Edit; cancel: () => void;
}) {
  const [kind, setKind] = useState(draft.kind);
  const [start, setStart] = useState(timeInput(draft.start));
  const [end, setEnd] = useState(timeInput(draft.end));
  const [color, setColor] = useState(draft.color);
  const [deleting, setDeleting] = useState(false);
  const until = minutes(end) || DAY;
  const invalid = kind !== 'all' && until <= minutes(start);
  return (
    <Modal title={draft.id ? 'Edit event' : 'New event'} onClose={cancel}>
      <form className={s.form} onSubmit={e => {
        e.preventDefault();
        if (invalid) return;
        const f = new FormData(e.currentTarget);
        save({
          id: draft.id || crypto.randomUUID(), title: String(f.get('title')).trim(),
          day: String(f.get('date')), kind, color, done: f.has('done'),
          start: kind === 'all' ? 0 : minutes(start), end: kind === 'all' ? DAY : until,
        });
      }}>
        <label>Title<input name="title" autoFocus required pattern=".*\S.*" maxLength={160} defaultValue={draft.title} placeholder="Event title"/></label>
        <div className={s.split}>
          <label>Date<input type="date" name="date" defaultValue={draft.day} required min="1000-01-01" max="9999-12-31"/></label>
          <label>Type<select value={kind} onChange={e => setKind(e.target.value as EventItem['kind'])}>
            <option value="event">Event</option><option value="all">All day</option><option value="task">Task</option>
          </select></label>
        </div>
        {kind !== 'all' && <div className={s.split}>
          <label>Starts<input type="time" required value={start} onChange={e => {
            const next = e.target.value;
            if (next) setEnd(timeInput(Math.min(DAY, minutes(next) + Math.max(15, until - minutes(start) || 60))));
            setStart(next);
          }}/></label>
          <label>Ends<input type="time" required value={end} onChange={e => setEnd(e.target.value)}/></label>
        </div>}
        {invalid && <p role="alert">Choose a later end time, up to midnight.</p>}
        {kind === 'task' && <label className={s.checkbox}><input type="checkbox" name="done" defaultChecked={draft.done}/>Completed</label>}
        <div className={s.palette}>{Object.entries(eventColors).map(([name, value]) =>
          <button key={name} type="button" style={{ background: value }} aria-pressed={color === value} aria-label={name}
            title={name} onClick={() => setColor(value)}>{color === value && <Check size={16}/>}</button>)}
        </div>
        <div className={s.actions}>
          {draft.id && <button type="button" className={s.delete} onClick={() => deleting ? remove(draft) : setDeleting(true)}>
            {deleting ? 'Delete event?' : 'Delete'}
          </button>}
          <button type="button" onClick={cancel}>Cancel</button>
          <button className={s.primary} disabled={invalid}>{draft.id ? 'Save changes' : 'Add event'}</button>
        </div>
      </form>
    </Modal>
  );
}

const HOUR_HEIGHT = 54;

function positionWeek(events: EventItem[]) {
  // Consecutive overlapping intervals share the same number of columns.
  const placed: { event: EventItem; col: number; columns: number }[] = [];
  let cluster = 0, lastEnd = 0;
  const ends: number[] = [];
  function finish() {
    for (let i = cluster; i < placed.length; i++) placed[i].columns = ends.length;
    cluster = placed.length;
    ends.length = 0;
  }
  for (const event of events) {
    if (event.start >= lastEnd) finish();
    const col = ends.findIndex(end => end <= event.start);
    const index = col < 0 ? ends.length : col;
    ends[index] = Math.max(event.start + 24, event.end);
    lastEnd = Math.max(lastEnd, ends[index]);
    placed.push({ event, col: index, columns: 1 });
  }
  finish();
  return placed;
}

function EventBlock({ event, col, columns, days, edit, save }: {
  event: EventItem; col: number; columns: number; days: string[]; edit: Edit; save: Edit;
}) {
  const drag = useRef<{ x: number; y: number; start: number; day: string; moved: boolean }>();
  const index = days.indexOf(event.day);
  function move(e: PointerEvent<HTMLButtonElement>) {
    const gesture = drag.current;
    if (!gesture) return;
    const dx = e.clientX - gesture.x, dy = e.clientY - gesture.y;
    if (!gesture.moved && Math.hypot(dx, dy) < 6) return;
    gesture.moved = true;
    const width = e.currentTarget.parentElement!.getBoundingClientRect().width;
    const shift = clamp(Math.round(dx / width), -index, days.length - index - 1);
    const start = clamp(event.start + 15 * Math.round(4 * dy / HOUR_HEIGHT), 0, DAY - event.end + event.start);
    gesture.start = start;
    gesture.day = days[index + shift];
    e.currentTarget.dataset.drag = 'true';
    e.currentTarget.style.transform = `translate(${shift * width}px, ${(start - event.start) * HOUR_HEIGHT / 60}px)`;
  }
  function end(e: PointerEvent<HTMLButtonElement>) {
    const gesture = drag.current;
    e.currentTarget.style.transform = '';
    delete e.currentTarget.dataset.drag;
    if (gesture?.moved && e.type === 'pointerup') {
      save({ ...event, day: gesture.day, start: gesture.start, end: gesture.start + event.end - event.start });
    }
    if (e.type === 'pointercancel') drag.current = undefined;
  }
  return <button className={s.block} data-kind={event.kind} title={event.title + ' · ' + range(event)}
    style={{ top: event.start * HOUR_HEIGHT / 60, height: Math.max(20, (event.end - event.start) * HOUR_HEIGHT / 60 - 2),
      left: `calc(${percent(col / columns)} + 1px)`, width: `calc(${percent(1 / columns)} - 2px)`,
      background: event.kind === 'task' ? undefined : event.color }}
    onClick={e => { if (!drag.current?.moved || e.detail === 0) edit(event); drag.current = undefined; }}
    onPointerDown={e => {
      if (e.button !== 0) return;
      drag.current = { x: e.clientX, y: e.clientY, day: event.day, start: event.start, moved: false };
      e.currentTarget.setPointerCapture(e.pointerId);
    }}
    onPointerMove={move} onPointerUp={end} onPointerCancel={end}>
    <span className={event.done ? s.crossed : ''}>{event.title}</span>
    {event.end - event.start >= 42 && <small>{range(event)}</small>}
  </button>;
}

type CalendarProps = { days: string[]; now: number; select: (day: string) => void; edit: Edit; save: Edit };
function WeekView({ days, now, select, edit, save }: CalendarProps) {
  const { data, today } = usePlanner();
  const scroll = useRef<HTMLDivElement>(null);
  const columns = days.map(day => ({ day, events: eventsOn(data.agenda.events, day) }));
  const firstDay = days[0];
  const firstHour = Math.min(6.8, ...columns.flatMap(col => col.events.filter(e => e.kind !== 'all').map(e => e.start / 60 - .3)));
  useEffect(() => {
    const viewport = scroll.current!;
    const frame = requestAnimationFrame(() => {
      viewport.scrollTop = Math.max(0, firstHour * HOUR_HEIGHT);
      const active = viewport.querySelector<HTMLElement>('[aria-current="date"]');
      if (active) {
        // Start at a whole column beyond the sticky hour labels.
        const nearby = Math.floor((viewport.clientWidth - 56) / (2 * active.clientWidth));
        viewport.scrollLeft = active.offsetLeft - 56 - nearby * active.clientWidth;
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [firstDay, days.length, firstHour]);

  return (
    <div className={s.weekScroll} ref={scroll}>
      <div className={s.weekGrid} style={{ '--days': days.length, gridTemplateColumns: `56px repeat(${days.length}, minmax(0,1fr))` } as CSSProperties}>
        <div className={s.dayTitles}>
          <span>All day</span>
          {columns.map(({ day, events }) => (
            <div key={day}>
              <button className={s.dayLabel} aria-current={today === day ? 'date' : undefined} onClick={() => select(day)}>
                {dateLabel(day, { weekday: 'short' })}
                <span>{onDay(day).getDate()}</span>
                <div className={s.dots}>
                  {data.habits.filter(h => data.days[day]?.values[h.id] >= h.target).slice(0, 9).map(h =>
                    <i key={h.id} title={h.title} style={{ background: h.color }}/>)}
                </div>
              </button>
              <div className={s.allDay}>
                <button aria-label={'All day event on ' + dateLabel(day)} onClick={() => edit(newEvent(day, 0, 'all'))}/>
                {events.filter(e => e.kind === 'all').map(event =>
                  <button key={event.id} onClick={() => edit(event)} style={{background: event.color}}>{event.title}</button>)}
              </div>
            </div>
          ))}
        </div>
        <div className={s.hours}>{HOURS.map(hour => <span key={hour} style={{ height: HOUR_HEIGHT }}>{clock(hour * 60)}</span>)}</div>
        {columns.map(({ day, events }) => (
          <div key={day} className={s.dayColumn} data-today={day === today}>
            {HOURS.map(hour => <button key={hour} className={s.slot} style={{ height: HOUR_HEIGHT }}
              aria-label={'Add event on ' + dateLabel(day) + ' at ' + clock(60 * hour)}
              onClick={e => edit(newEvent(day, hour * 60 + (e.nativeEvent.offsetY > HOUR_HEIGHT / 2 ? 30 : 0)))}/>)}
            {positionWeek(events.filter(e => e.kind !== 'all')).map(item =>
              <EventBlock key={item.event.id} {...item} days={days} edit={edit} save={save}/>)}
            {day === today && <span className={s.weekNow} style={{ top: now * HOUR_HEIGHT / 60 }}/>}
          </div>
        ))}
      </div>
    </div>
  );
}

function Calendar({ now, save, remove }: { now: number; save: Edit; remove: Edit }) {
  const { today, data, panel } = usePlanner();
  const [mode, setMode] = useState(panel === 'calendar-day' ? 'Day' : 'Week');
  const [day, setDay] = useState(today);
  const [draft, setDraft] = useState<EventItem>();
  const date = onDay(day);
  const month = day.slice(0, 7);
  const first = monday(mode === 'Month' ? month + '-01' : day);
  const days = mode === 'Day' ? [day] : Array.from({ length: mode === 'Month' ? 42 : 7 }, (_, i) => moveDay(first, i));
  const title = mode === 'Month' ? dateLabel(day, { month: 'long', year: 'numeric' }) :
    mode === 'Day' ? dateLabel(day, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) :
    dateLabel(first) + ' – ' + dateLabel(days[6]);
  function move(direction: number) {
    if (mode !== 'Month') setDay(moveDay(day, direction * days.length));
    else setDay(dayKey(new Date(date.getFullYear(), date.getMonth() + direction, 1)));
  }
  const select = (next: string) => { setDay(next); setMode('Day'); };
  if (draft) {
    return <EventEditor draft={draft} save={e => { save(e); setDay(e.day); setDraft(undefined); }}
      remove={e => { remove(e); setDraft(undefined); }} cancel={() => setDraft(undefined)}/>;
  }
  return <Modal title={title} className={s.calendar}>
    <div className={s.toolbar}>
      <div className={s.group}>
        <button onClick={() => move(-1)} aria-label="Previous"><ChevronLeft size={16}/></button>
        <button onClick={() => setDay(today)}>Today</button>
        <button onClick={() => move(1)} aria-label="Next"><ChevronRight size={16}/></button>
      </div>
      <div className={s.segment}>
        {['Month', 'Week', 'Day', 'Plan'].map(m => <button key={m} aria-pressed={mode === m} onClick={() => setMode(m)}>{m}</button>)}
      </div>
      <button className={s.primary} onClick={() => setDraft(newEvent(day))}><Plus size={16}/>Event</button>
    </div>
    {mode === 'Month' ? <div className={s.month}>
      {days.slice(0, 7).map(d => <span key={d}>{dateLabel(d, { weekday: 'short' })}</span>)}
      {days.map(d => {
        const events = eventsOn(data.agenda.events, d);
        return <button key={d} onClick={() => select(d)} aria-label={dateLabel(d) + ', ' + events.length + ' events'}
          data-other={!d.startsWith(month)} aria-current={today === d ? 'date' : undefined}>
          <span>{onDay(d).getDate()}</span>
          {events.slice(0, 2).map(e => <small key={e.id} style={{ background: e.color }}>{e.title}</small>)}
          {events.length > 2 && <em>+{events.length - 2}</em>}
        </button>;
      })}
    </div> : mode === 'Plan' ? <div className={s.plan}>
      {days.map(d => <div key={d}>
        <button onClick={() => setDraft(newEvent(d))}>{dateLabel(d, { weekday: 'long', month: 'short', day: 'numeric' })}<Plus size={16}/></button>
        {eventsOn(data.agenda.events, d).map(e =>
          <button key={e.id} onClick={() => setDraft(e)} style={{borderLeftColor:e.color}}>
            <span className={e.done ? s.crossed : ''}>{e.title}</span><small>{range(e)}</small></button>)}
      </div>)}
    </div> : <WeekView days={days} now={now} edit={setDraft} save={save} select={select}/>}
  </Modal>;
}

export function Agenda() {
  const { today, panel, open, close, update } = usePlanner();
  const [draft, setDraft] = useState<EventItem>();
  const now = useClock();
  function setEvent(event: EventItem, remove = false) {
    update(d => ({ ...d, agenda: { ...d.agenda,
      events: remove ? d.agenda.events.filter(e => e.id !== event.id) : putItem(d.agenda.events, event) } }));
  }
  const dismiss = () => { setDraft(undefined); close(); };
  return <>
    <TopThree/>
    <Schedule now={now} edit={event => { setDraft(event); open('event'); }} save={setEvent}/>
    {panel === 'event' && <EventEditor draft={draft ?? newEvent(today)} save={e => { setEvent(e); dismiss(); }}
      remove={e => { setEvent(e, true); dismiss(); }} cancel={dismiss}/>}
    {(panel === 'calendar' || panel === 'calendar-day') &&
      <Calendar now={now} save={setEvent} remove={e => setEvent(e, true)}/>}
  </>;
}
