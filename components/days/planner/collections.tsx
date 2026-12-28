'use client';

import { useState, type ReactNode } from 'react';
import {
  ArrowUpRight, BookOpen, Check, ChevronLeft, ChevronRight, Coffee, House, Leaf,
  Link2, Minus, MoreHorizontal, Pencil, PiggyBank, Pin, Plus, Rocket, ShoppingBasket, Ticket, Wallet,
} from 'lucide-react';
import { dayKey } from '@/lib/days';
import { Modal, usePlanner } from './context';
import { adjusted, type PlannerData } from './model';
import {
  dateLabel, moveDay, onDay, putItem, type AgendaData, type Expense, type Goal, type Note, type Photo,
} from './agenda-model';
import c from './agenda.module.css';
import s from './collections.module.css';

const field = (f: FormData, key: string) => String(f.get(key) ?? '').trim();
const cents = (f: FormData) => Math.round(Number(f.get('amount')) * 100);
const money = (n: number) => (n / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: n % 100 ? 2 : 0 });
const newId = () => crypto.randomUUID();
const monthName = (key: string) => dateLabel(key + '-01', { month: 'short', year: 'numeric' });

type Collection = 'goals' | 'expenses' | 'photos' | 'notes';
function useList<K extends Collection>(key: K) {
  const { data, update } = usePlanner();
  type Item = AgendaData[K][number];
  function change(item: Item, remove = false) {
    update(d => {
      const items: Item[] = d.agenda[key];
      const next = remove ? items.filter(it => it.id !== item.id) : putItem(items, item);
      return { ...d, agenda: { ...d.agenda, [key]: next } };
    });
  }
  return { items: data.agenda[key], change };
}

function Heading({ title, add, expand }: { title: string; add?: () => void; expand?: () => void }) {
  return <div className={c.header}><div><h2>{title}</h2></div>
    {add && <button className="round-action" onClick={add} aria-label={'Add to ' + title}><Plus size={16}/></button>}
    {expand && <button className="round-action" onClick={expand} aria-label={'Open ' + title}><ArrowUpRight size={16}/></button>}
  </div>;
}

function Editor({ title, save, cancel, remove, children, disabled }: {
  title: string; save: (f: FormData) => void; cancel: () => void; remove?: () => void; children: ReactNode; disabled?: boolean;
}) {
  const [confirm, setConfirm] = useState(false);
  return <Modal title={title} onClose={cancel}>
    <form className={c.form} onSubmit={e => { e.preventDefault(); save(new FormData(e.currentTarget)); }}>
      {children}
      <div className={c.actions}>
        {remove && <button type="button" className={c.delete} onClick={() => confirm ? remove() : setConfirm(true)}>
          {confirm ? 'Delete permanently?' : 'Delete'}</button>}
        <button type="button" onClick={cancel}>Cancel</button><button className={c.primary} disabled={disabled}>Save</button>
      </div>
    </form>
  </Modal>;
}

function Title({ text, label = 'Title' }: { text?: string; label?: string }) {
  return <label>{label}<input autoFocus required pattern=".*\S.*" name="title" maxLength={120} defaultValue={text}/></label>;
}

const groups = {
  Mind: ['#b39ae2', Leaf], Growth: ['#76c4b6', BookOpen], 'Work & Study': ['#8aafd7', Rocket],
  Money: ['#8dbe87', PiggyBank], Personal: ['#efaa90', House],
} as const;

function progress(goal: Goal, data: PlannerData) {
  const habit = data.habits.find(h => h.id === goal.habit);
  const count = habit ? Object.values(data.days).filter(day => day.values[habit.id] >= habit.target).length : 0;
  const value = goal.steps ? goal.steps.filter(step => step.done).length : Math.max(0, goal.value + count);
  const target = goal.steps ? goal.steps.length : goal.target;
  const amount = (n: number) => goal.unit === '$' ? money(Math.round(n * 100)) :
    n.toLocaleString() + ' ' + (goal.steps && n === 1 ? 'milestone' : goal.unit);
  const ratio = Math.min(100, Math.round(value / (target || 1) * 100));
  return { value, count, habit, ratio, label: amount(value), total: amount(target) };
}

function GoalEditor({ goal, save, cancel, remove }: {
  goal?: Goal; save: (goal: Goal) => void; cancel: () => void; remove?: () => void;
}) {
  const { data } = usePlanner();
  const [steps, setSteps] = useState(!!goal?.steps);
  return <Editor title={goal ? 'Edit goal' : 'New goal'} cancel={cancel} remove={remove} save={f => {
    const habit = field(f, 'habit');
    const amount = Number(field(f, 'value'));
    const updated: Goal = {
      id: goal?.id || newId(), title: field(f,'title'), why: field(f,'why'), group: field(f,'group'),
      by: field(f,'by'), value: amount, target: Number(field(f, 'target')), unit: steps ? 'milestones' : field(f, 'unit'), habit,
    };
    if (steps) updated.steps = field(f,'steps').split('\n').map(t => t.trim()).filter(Boolean)
      .map((title, i) => ({ title, id: newId(), done: goal?.steps?.[i]?.done ?? false }));
    else if (habit) updated.value -= progress(updated, data).count;
    save(updated);
  }}>
    <Title text={goal?.title} label="Goal"/>
    <div className={c.split}>
      <label>Area<select name="group" defaultValue={goal?.group}>{Object.keys(groups).map(k => <option key={k}>{k}</option>)}</select></label>
      <label>By month<input type="month" name="by" placeholder="YYYY-MM" pattern="[1-9][0-9]{3}-(0[1-9]|1[0-2])" defaultValue={goal?.by}/></label>
    </div>
    <label>Why it matters<input name="why" maxLength={220} defaultValue={goal?.why}/></label>
    <div className={c.segment}>{['Number','Milestones'].map((name,i) =>
      <button type="button" key={name} aria-pressed={steps === !!i} onClick={() => setSteps(!!i)}>{name}</button>)}</div>
    {steps ? <label>One milestone per line<textarea required name="steps" rows={5} maxLength={2000}
      defaultValue={goal?.steps?.map(t => t.title).join('\n')} onChange={e => e.target.setCustomValidity(e.target.value.trim() ? '' : 'Add a milestone')}/></label> : <>
      <div className={c.split}>
        <label>Current<input required name="value" type="number" min="0" step="0.01" defaultValue={goal ? progress(goal,data).value : 0}/></label>
        <label>Target<input required name="target" type="number" min=".01" step=".01" defaultValue={goal?.target || 10}/></label>
      </div>
      <label>Unit<input name="unit" placeholder="Books, sessions, $" maxLength={24} defaultValue={goal?.unit}/></label>
      <label>Count each day you complete<select name="habit" defaultValue={goal?.habit}>
        <option value="">Update manually</option>{data.habits.map(h => <option key={h.id} value={h.id}>{h.title}</option>)}
      </select></label>
    </>}
  </Editor>;
}

function Goals() {
  const { data, panel, open, close } = usePlanner();
  const { items, change } = useList('goals');
  const [editing, setEditing] = useState<Goal | null>();
  const done = items.filter(goal => progress(goal, data).ratio === 100).length;
  function card(goal: Goal, full: boolean) {
    const { value, habit, ratio, label, total } = progress(goal, data);
    const [color, Icon] = groups[goal.group as keyof typeof groups] || groups.Personal;
    const edit = () => { setEditing(goal); open('goal'); };
    const ring = <div className={s.ring} style={{ color }}><svg viewBox="0 0 44 44">
      <circle cx="22" cy="22" r="19" stroke="var(--line)"/>
      <circle cx="22" cy="22" r="19" stroke="currentColor" pathLength="100" strokeDasharray={ratio + ' 100'}/>
    </svg><span>{ratio}{full ? '%' : ''}</span></div>;
    if (!full) return <button key={goal.id} className={s.summary} onClick={edit}>{ring}
      <span>{goal.title}<small>{label} / {total}</small></span></button>;
    return <article className={s.goal} key={goal.id} style={{background: 'radial-gradient(ellipse at top right, '+ color +'20, transparent 64%)'}}>
      <div className={s.goalTop}>
        <i style={{color,background:color+'18'}}><Icon size={18}/></i>
        <div><small><span style={{color}}>{goal.group}</span>{goal.by && '　by ' + monthName(goal.by)}</small>
          <h3>{goal.title}</h3>{goal.why && <em>“{goal.why}”</em>}</div>
        {ring}<button onClick={edit} aria-label={'Edit ' + goal.title}><MoreHorizontal size={18}/></button>
      </div>
      {goal.steps ? <>
        {goal.steps.map(step => <button key={step.id} className={s.step} onClick={() =>
          change({ ...goal, steps: goal.steps?.map(it => it === step ? { ...step, done: !step.done } : it) })}>
          <i style={step.done ? {background:color,borderColor:color} : {}}>{step.done && <Check size={13}/>}</i>
          <span className={step.done ? c.crossed : ''}>{step.title}</span>
        </button>)}
        <button className={s.step} onClick={edit}><Plus size={16}/>Add a milestone</button>
      </> : <>
        <div className={s.quantity}><div><span>{label}</span> of {total}</div>
          {[-1, 1].map(delta => <button className="round-action" key={delta}
            disabled={delta < 0 && value <= 0 || delta > 0 && value >= goal.target}
            aria-label={(delta < 0 ? 'Decrease ' : 'Increase ') + goal.title}
            onClick={() => change({ ...goal, value: goal.value + (delta < 0 ? -Math.min(1,value) : Math.min(1,goal.target-value)) })}>
            {delta < 0 ? <Minus size={14}/> : <Plus size={14}/>}</button>)}
        </div>
        <div className={s.bar}><i style={{ background: color, width: ratio + '%' }}/></div>
        {habit && <small><Link2 size={13}/>Counting {habit.title} automatically</small>}
      </>}
    </article>;
  }

  return <section id="goals" className={'widget ' + s.widget}>
    <div className={c.header}><div><h2>Goals</h2></div><button className={s.subtle} onClick={() => open('goal')}>See all</button></div>
    {items.slice(0, 3).map(goal => card(goal, false))}
    {!items.length && <button className={s.empty} onClick={() => { setEditing(null); open('goal'); }}><Plus size={18}/>Set a goal</button>}
    {panel === 'goal' && (editing !== undefined ?
      <GoalEditor goal={editing ?? undefined} save={g => { change(g); setEditing(undefined); }} cancel={() => setEditing(undefined)}
        remove={editing ? () => { change(editing, true); setEditing(undefined); } : undefined}/> :
      <Modal title="Where you’re headed" className={s.large} onClose={close}>
        <div className={c.toolbar}><span className={s.subtle}>{items.length - done} active, {done} achieved</span>
          <button className={s.subtle} onClick={() => open('vision')}>Vision board</button>
          <button className={c.primary} onClick={() => setEditing(null)}><Plus size={16}/>Goal</button>
        </div>
        <div className={s.goals}>{items.map(goal => card(goal, true))}</div>
      </Modal>)}
  </section>;
}

const moods = ['Rough', 'Low', 'Okay', 'Good', 'Great'];
const faces = ['😞','🙁','😐','🙂','😁'];
const colors = ['#6480a8','#9290af','#baafb1','#e59d70','#ffc656'];
function JournalEditor({ day, select, close }: { close: () => void; day: string; select: (day: string) => void }) {
  const { data, today, update } = usePlanner();
  const entry = data.agenda.journal[day];
  const [mood, setMood] = useState(data.days[day]?.mood);
  const [text, setText] = useState(entry?.text ?? '');
  const [highlights, setHighlights] = useState(entry?.highlights ?? ['', '', '']);
  function save() {
    update(d => {
      const journal = { ...d.agenda.journal };
      const wasWritten = !!journal[day];
      const written = !!(text.trim() || highlights.some(t => t.trim()));
      if (written) journal[day] = { text, highlights };
      else delete journal[day];
      const next = { ...d, agenda: { ...d.agenda, journal }, days: {
        ...d.days, [day]: { ...d.days[day], values: d.days[day]?.values ?? {}, mood },
      } };
      return (written || wasWritten) && d.habits.some(h => h.id === 'journal') ? adjusted(next,day,'journal',written ? 1 : 0) : next;
    });
  }
  function go(next: string) { save(); select(next); }
  const first = day.slice(0,7) + '-01';
  const date = onDay(day);
  const count = new Date(date.getFullYear(), date.getMonth()+1, 0).getDate();
  return <Modal title="Dear diary" className={s.diary} onClose={close}>
    <div className={s.arrows}>
      <button onClick={() => go(moveDay(day,-1))} aria-label="Previous day"><ChevronLeft size={17}/></button>
      {dateLabel(day, {weekday:'short',month:'short',day:'numeric',year:'numeric'})}
      <button onClick={() => go(moveDay(day,1))} disabled={day >= today} aria-label="Next day"><ChevronRight size={17}/></button>
    </div>
    <div className={s.faces}>{moods.map((name,i) =>
      <button key={name} aria-pressed={mood === i + 1} onClick={() => setMood(mood === i + 1 ? undefined : i + 1)}>
        <span>{faces[i]}</span>{name}
      </button>)}</div>
    <div className={s.paper}>
      <textarea aria-label="Diary entry" maxLength={5000} placeholder="One line is plenty." rows={6} value={text} onChange={e => setText(e.target.value)}/>
      <div><h3>Three good things</h3>{highlights.map((item,i) =>
        <input key={i} aria-label={'Good thing ' + (i+1)} maxLength={150} placeholder={(i+1) + '.'} value={item}
          onChange={e => setHighlights(highlights.map((t,j) => i === j ? e.target.value : t))}/>)}</div>
    </div>
    <div className={s.moodDays}>{Array.from({length:count},(_,i) => {
      const key = moveDay(first,i), score = key === day ? mood : data.days[key]?.mood;
      return <button key={key} disabled={key > today} aria-current={key === day ? 'date' : undefined}
        title={dateLabel(key) + (score ? ' · ' + moods[score-1] : '')} style={score ? {background:colors[score-1],color:'#15182c'} : {}} onClick={() => go(key)}>{i+1}</button>;
    })}</div>
    <div className={c.actions}><button className={c.primary} onClick={() => { save(); close(); }}>Save entry</button></div>
  </Modal>;
}

function Journal() {
  const { data, panel, open, close, today } = usePlanner();
  const [date, setDate] = useState<string>();
  const entries = Object.keys(data.agenda.journal).sort().reverse();
  const write = (date: string) => { setDate(date); open('journal'); };
  return <section id="journal" className={'widget ' + s.widget}>
    <Heading title="Journal" add={() => write(today)}/>
    <button className={s.page} onClick={() => write(today)}>
      <span>{dateLabel(today,{weekday:'long',day:'numeric',month:'long'})}</span>
      <p>{data.agenda.journal[today]?.text || 'How was your day?'}</p><Pencil size={16}/>
    </button>
    <div className={s.recent}>{entries.filter(d => d !== today).slice(0,3).map(d =>
      <button key={d} onClick={() => write(d)}>{dateLabel(d)}</button>)}</div>
    {panel === 'journal' && <JournalEditor key={date ?? today} day={date ?? today} select={setDate} close={() => { setDate(undefined); close(); }}/>}
  </section>;
}

const categories = { Groceries: ShoppingBasket, Leisure: Ticket, Home: House, Dining: Coffee, Other: Wallet };
function WalletWidget() {
  const { data, today, panel, open, close, update } = usePlanner();
  const { items, change } = useList('expenses');
  const [month, setMonth] = useState(today.slice(0,7));
  const [editing, setEditing] = useState<Expense>();
  const date = onDay(month + '-01');
  const entries = items.filter(e => e.day.startsWith(month)).sort((a,b) => b.day.localeCompare(a.day));
  const budget = data.agenda.budgets[month] || 0;
  const spent = entries.reduce((n,e) => n + e.cents,0);
  const left = budget - spent;
  const dismiss = () => { setEditing(undefined); close(); };
  const move = (n: number) => setMonth(dayKey(new Date(date.getFullYear(),date.getMonth()+n,1)).slice(0,7));
  return <section id="money" className={'widget ' + s.widget}>
    <Heading title="Money" add={() => open('expense')}/>
    <div className={s.arrows}>
      <button aria-label="Previous month" onClick={() => move(-1)}><ChevronLeft size={16}/></button>
      {monthName(month)}
      <button aria-label="Next month" onClick={() => move(1)}><ChevronRight size={16}/></button>
    </div>
    <button className={s.balance} onClick={() => open('budget')}>
      <span>{money(budget ? left : spent)}</span>{budget ? ' left of ' + money(budget) : ' spent · Set budget'} <Pencil size={13}/>
    </button>
    {budget > 0 && <div className={s.bar}><i style={{ background:'#8bcca4',width:Math.max(0,left / budget * 100)+'%' }}/></div>}
    <div className={s.receipt}>
      {entries.map(item => {
        const Icon = categories[item.category as keyof typeof categories] || Wallet;
        return <button key={item.id} onClick={() => { setEditing(item); open('expense'); }}>
          <Icon size={15}/><span>{item.title}</span>{money(item.cents)}</button>;
      })}
      {!entries.length && <button onClick={() => open('expense')}><Plus size={16}/>Add an expense</button>}
    </div>
    {panel === 'budget' && <Editor title={monthName(month) + ' budget'} cancel={close} save={f => {
      update(d => ({ ...d, agenda:{ ...d.agenda, budgets:{ ...d.agenda.budgets, [month]: cents(f) } } }));
      close();
    }}>
      <label>Monthly budget ($)<input autoFocus type="number" required min="0" step=".01" name="amount" defaultValue={budget/100}/></label>
    </Editor>}
    {panel === 'expense' && <Editor title={editing ? 'Edit expense' : 'New expense'} cancel={dismiss}
      remove={editing ? () => { change(editing,true); dismiss(); } : undefined} save={f => {
        const day = field(f,'date');
        change({ id: editing?.id || newId(), title: field(f,'title'), category: field(f,'category'), day, cents: cents(f) });
        setMonth(day.slice(0,7));
        dismiss();
      }}>
      <Title label="What did you buy?" text={editing?.title}/>
      <div className={c.split}>
        <label>Amount ($)<input name="amount" type="number" min=".01" step=".01" required defaultValue={editing && editing.cents / 100}/></label>
        <label>Date<input name="date" type="date" required defaultValue={editing?.day ?? (today.startsWith(month) ? today : month + '-01')}/></label>
      </div>
      <label>Category<select name="category" defaultValue={editing?.category ?? 'Other'}>
        {Object.keys(categories).map(k => <option key={k}>{k}</option>)}
      </select></label>
    </Editor>}
  </section>;
}

const scenes = ['Sunset', 'Mountains', 'Lisbon'];
function Scene({ art }: { art: string }) {
  if (art.startsWith('data:image/jpeg;base64,')) return <div className={s.scene} style={{backgroundImage:'url('+ art +')'}}/>;
  return <svg viewBox="0 0 120 96" className={s.scene} aria-hidden="true">
    {art === 'Sunset' ? <>
      <defs><linearGradient id="board-dusk" x2="0" y2="1">
        <stop stopColor="#eda292"/><stop offset=".6" stopColor="#ffd1a2"/><stop offset="1" stopColor="#a883bc"/>
      </linearGradient></defs>
      <path fill="url(#board-dusk)" d="M0 0H120V96H0Z"/>
      <circle cx="61" cy="57" r="17" fill="#fff2bc"/><path fill="#b489ab" d="M0 57L61 59L120 55V96H0Z"/>
      <path stroke="#ffe3c4" d="M39 61H77M53 64H70M49 67H75M51 70H64M61 74H71"/>
      <path fill="#6a577d" d="M0 75Q23 74 55 86L120 68V96H0Z"/>
    </> : art === 'Mountains' ? <>
      <path fill="#ced9ed" d="M0 0H120V96H0Z"/>
      <path fill="#93a5bb" d="M0 70L37 17L72 56L95 19L120 52V96H0Z"/>
      <path fill="#fcfcf8" d="M20 42L37 17L56 39L40 34L34 42L31 34ZM80 43L95 19L112 41L99 34L96 41L92 35Z"/>
      <path fill="#637889" d="M0 39L33 61L63 33L110 72L120 66V96H0Z"/>
      <path fill="#dbe7ed" d="M48 47L63 33L82 49L65 44L62 50Z"/>
      <path fill="#aac9d7" d="M0 78H120V96H0Z"/><path fill="#3d5664" d="M0 69L53 84L0 89ZM120 59L75 86L120 94Z"/>
    </> : <>
      <path fill="#94c9df" d="M0 0H120V96H0Z"/><circle cx="83" cy="20" r="11" fill="#fff3d1"/>
      {['#f5be85','#fce5ca','#dca08c','#efbf6e','#afd4d4'].map((color,i) =>
        <g key={color} transform={`translate(${24*i} ${41-i*5+(i%2)*14})`}>
          <path fill={color} d="M0 0H24V80H0Z"/><path fill="#be7061" d="M-2 0L12 -10L26 0Z"/>
          <path fill="#64546a" d="M4 6H9V14H4ZM15 6H20V14H15ZM4 21H9V29H4ZM15 21H20V29H15ZM9 43V35Q12 31 15 35V43Z"/>
        </g>)}
    </>}
  </svg>;
}

function PhotoEditor({ item, save, cancel, remove }: {
  item?: Photo; save: (photo: Photo) => void; cancel: () => void; remove?: () => void;
}) {
  const { data, demo } = usePlanner();
  const [art, setArt] = useState(item?.art ?? scenes[0]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function choose(file?: File) {
    if (!file) return;
    setBusy(true);
    setError('');
    try {
      if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size > 16_000_000) throw new Error();
      const bitmap = await createImageBitmap(file);
      const canvas = document.createElement('canvas');
      canvas.width = 360;
      canvas.height = 288;
      const ctx = canvas.getContext('2d')!;
      const scale = Math.max(canvas.width / bitmap.width, canvas.height / bitmap.height);
      const w = bitmap.width * scale, h = bitmap.height * scale;
      ctx.drawImage(bitmap,(360-w)/2,(288-h)/2,w,h);
      bitmap.close();
      const jpeg = canvas.toDataURL('image/jpeg', .72);
      const used = data.agenda.photos.reduce((size, photo) => photo.id === item?.id ? size : size + photo.art.length,0);
      if (used + jpeg.length > 320_000) setError('The board is full. Remove a photo to make room.');
      else setArt(jpeg);
    } catch { setError('Choose a JPG, PNG or WebP under 16 MB.'); }
    finally { setBusy(false); }
  }
  return <Editor title={item ? 'Edit picture' : 'New picture'} cancel={cancel} remove={remove} disabled={busy || !!error}
    save={f => save({ id:item?.id ?? newId(), title:field(f,'title'), caption:field(f,'caption'), art, percent:Number(field(f,'percent')) })}>
    <Title text={item?.title}/><label>Next step<input maxLength={150} name="caption" defaultValue={item?.caption}/></label>
    <label>Progress (%)<input type="number" name="percent" min={0} max={100} defaultValue={item?.percent ?? 0}/></label>
    <div className={s.picker}>{scenes.map(scene =>
      <button key={scene} type="button" aria-pressed={art === scene} aria-label={scene} onClick={() => { setError(''); setArt(scene); }}>
        <Scene art={scene}/></button>)}
      {!scenes.includes(art) && <Scene art={art}/>}
    </div>
    <label>Choose a photo to save {demo ? 'in this browser' : 'with your planner'}<input type="file" accept="image/jpeg,image/png,image/webp" onChange={e => choose(e.target.files?.[0])}/></label>
    {error && <p role="alert">{error}</p>}
  </Editor>;
}

function Vision() {
  const { panel, open, close } = usePlanner();
  const { items, change } = useList('photos');
  const [editing, setEditing] = useState<Photo | null>();
  const add = () => { setEditing(null); open('vision'); };
  const card = (photo: Photo) => <button key={photo.id} className={s.photo} onClick={() => { setEditing(photo); open('vision'); }}>
    <Scene art={photo.art}/><span>{photo.title}</span><small>{photo.caption}</small>
    <div className={s.bar}><i style={{width:photo.percent+'%'}}/></div>
  </button>;
  const cancel = () => setEditing(undefined);
  return <section id="vision" className={'widget ' + s.widget}>
    <Heading title="Vision board" add={add} expand={() => open('vision')}/>
    {items.length ? <div className={s.previews}>{items.slice(0,3).map(card)}</div> :
      <button className={s.empty} onClick={add}><Plus size={16}/>Pin a picture</button>}
    {panel === 'vision' && (editing !== undefined ? <PhotoEditor item={editing ?? undefined} cancel={cancel}
      remove={editing ? () => { change(editing,true); cancel(); } : undefined} save={photo => { change(photo); cancel(); }}/> :
      <Modal title="Vision board" className={s.large} onClose={close}>
        <button className={c.primary} onClick={add}><Plus size={16}/>Picture</button>
        <div className={s.board}>{items.map(card)}</div>
      </Modal>)}
  </section>;
}

function Notes() {
  const { today, panel, open, close } = usePlanner();
  const { items, change } = useList('notes');
  const [editing, setEditing] = useState<Note>();
  const [query, setQuery] = useState('');
  const dismiss = () => { setEditing(undefined); close(); };
  const notes = items.filter(note => (note.title + ' ' + note.body).toLowerCase().includes(query.toLowerCase()))
    .sort((a,b) => Number(b.pinned)-Number(a.pinned) || b.day.localeCompare(a.day));
  return <section id="notes" className={'widget wide ' + s.widget}>
    <Heading title="Notes" add={() => open('note')}/>
    {items.length > 3 && <input className={s.search} type="search" aria-label="Search notes" placeholder="Search notes"
      value={query} onChange={e => setQuery(e.target.value)}/>}
    <div className={s.notes}>{notes.map(note =>
      <button className={s.summary} key={note.id} onClick={() => { setEditing(note); open('note'); }}>
        <span>{note.title}<small>{note.body || dateLabel(note.day)}</small></span>
        {note.pinned && <Pin size={15}/>}
      </button>)}
      {!notes.length && <button className={s.empty} onClick={() => open('note')}><Plus size={16}/>Write a note</button>}
    </div>
    {panel === 'note' && <Editor title={editing ? 'Edit note' : 'New note'} cancel={dismiss}
      remove={editing ? () => { change(editing,true); setQuery(''); dismiss(); } : undefined} save={f => {
        change({ id: editing?.id || newId(), title:field(f,'title'), body:field(f,'body'), pinned:f.has('pin'), day:today });
        setQuery(''); dismiss();
      }}>
      <Title text={editing?.title}/>
      <label>Note<textarea name="body" rows={8} defaultValue={editing?.body} maxLength={10000}/></label>
      <label className={c.checkbox}><input name="pin" type="checkbox" defaultChecked={editing?.pinned}/>Pin to the top</label>
    </Editor>}
  </section>;
}

export function Collections() {
  return <><Goals/><Vision/><Journal/><WalletWidget/><Notes/></>;
}
