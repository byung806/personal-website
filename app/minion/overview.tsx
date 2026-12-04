'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { MessageCircle, Check, X, ChevronLeft, GitBranch, AlertTriangle } from 'lucide-react';
import Chat from './chat';
import ActivityPanel from './activity-panel';
import { W, H, NODES, TOOLS, EDGES, RETURN, FIELD, MAX_GOALS, link, through, radius, goalSpot, dive } from './overview-map';
import { demoSnapshot, demoGoal } from './overview-demo';
import './overview.css';

type Goal = { id: string; outcome: string; state: string; created: number; updated: number; sources: number; actions: Record<string, number>; live: boolean };
export type Msg = { id: string; dir: 'in' | 'out'; at: number; text: string; goal: string | null; state: string | null; job?: string | null };
type Evt = { id: number; at: number; to: string; failed: boolean; source: 'worker' | 'workflow'; tool?: string; op?: string | null; job?: string | null; workflow?: string | null };
type Job = { id: string; kind: string; state: string; started?: number | null; created?: number };
export type Snapshot = { at: number; live: boolean; jobs: Job[];
  workflows: { id: string; workflow: string; state: string; node?: string }[]; events: Evt[]; messages: Msg[]; goals: Goal[] };
export type GoalDetail = { id: string; outcome: string; state: string; created: number; updated: number;
  actions: { kind: string; state: string; due: number | null; label: string }[]; messages: Msg[]; jobs: Job[] };
type Selection = { type: 'node'; id: string } | { type: 'goal'; id: string } | { type: 'msg'; msg: Msg } | { type: 'job'; id: string };

type Leg = { d: string; arrive?: string };
type Flight = { legs: { el: SVGPathElement; len: number; arrive?: string; done?: boolean }[]; total: number; t0: number; speed: number;
  dot: SVGCircleElement; tail: SVGCircleElement; bubble?: HTMLDivElement; goal?: string };
const PULSE = 520, CARRY = 230; // viewBox units per second: tool pulses vs. readable message bubbles
const ago = (at: number) => { const s = Math.max(0, Date.now() / 1000 - at); return s < 60 ? `${Math.round(s)}s` : s < 3600 ? `${Math.round(s / 60)}m` : s < 86400 ? `${Math.round(s / 3600)}h` : `${Math.round(s / 86400)}d`; };
const when = (at: number) => new Date(at * 1000).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const traceable = (kind: string) => ['chat', 'task_review'].includes(kind);

export default function Overview() {
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [auth, setAuth] = useState<boolean | null>(null);
  const [online, setOnline] = useState(true);
  const [hover, setHover] = useState<string | null>(null);
  const [trail, setTrail] = useState<Selection[]>([]);
  const [demo, setDemo] = useState(false);
  const layer = useRef<SVGGElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const canvas = useRef<HTMLDivElement>(null);
  const bubbles = useRef<HTMLDivElement>(null);
  const seen = useRef<{ events: Set<number>; messages: Set<string>; runs: Set<string> } | null>(null);
  const flights = useRef<Flight[]>([]);
  const frame = useRef(0);
  const openRef = useRef<(s: Selection) => void>(() => {});
  const open = (s: Selection) => setTrail(t => [...t, s]);
  openRef.current = open;
  const selected = trail[trail.length - 1];

  const goals = useMemo(() => {
    if (!snap) return [];
    const openGoals = snap.goals.filter(g => g.state === 'open').sort((a, b) => b.created - a.created);
    const done = snap.goals.filter(g => g.state !== 'open').sort((a, b) => b.updated - a.updated);
    return [...openGoals, ...done].slice(0, MAX_GOALS).map((g, i) => ({ ...g, ...goalSpot(i), r: radius(g.sources) }));
  }, [snap]);
  const goalsRef = useRef(goals); goalsRef.current = goals;
  const hidden = snap ? Math.max(0, snap.goals.length - goals.length) : 0;

  // Imperative animation layer: React renders the map; particles never trigger re-renders.
  function mark(id: string, kind: string, on: boolean | 'flash') {
    const el = svg.current?.querySelector<SVGGElement>(`[data-node="${id}"]`);
    if (!el) return;
    if (on !== 'flash') { el.classList.toggle(kind, on); return; }
    el.classList.remove(kind); void el.getBoundingClientRect(); el.classList.add(kind);
    window.setTimeout(() => el.classList.remove(kind), 1500);
  }
  function launch(legs: Leg[], tone: string, delay = 0, carry?: { msg: Msg; goal?: string; dest: string }) {
    window.setTimeout(() => {
      const g = layer.current;
      if (!g) return;
      const ns = 'http://www.w3.org/2000/svg';
      const paths = legs.map(leg => {
        const el = document.createElementNS(ns, 'path');
        el.setAttribute('d', leg.d); el.setAttribute('class', carry ? `ov-route ${tone}` : 'ov-ghost'); g.appendChild(el);
        return { el, len: el.getTotalLength(), arrive: leg.arrive };
      });
      const tail = document.createElementNS(ns, 'circle'), dot = document.createElementNS(ns, 'circle');
      tail.setAttribute('class', `ov-tail ${tone}`); dot.setAttribute('class', `ov-dot ${tone}`);
      g.appendChild(tail); g.appendChild(dot);
      let bubble: HTMLDivElement | undefined;
      if (carry && bubbles.current) {
        bubble = document.createElement('div');
        bubble.className = `ov-bubble ${tone}`;
        const text = document.createElement('p'); text.textContent = carry.msg.text || '(attachment)';
        const dest = document.createElement('span'); dest.textContent = '→ ' + carry.dest;
        bubble.append(text, dest);
        bubble.onclick = () => openRef.current({ type: 'msg', msg: carry.msg });
        bubbles.current.appendChild(bubble);
        if (carry.goal) mark('goal:' + carry.goal, 'target', true);
      }
      flights.current.push({ legs: paths, total: paths.reduce((s, p) => s + p.len, 0), t0: performance.now(),
        speed: carry ? CARRY : PULSE, dot, tail, bubble, goal: carry?.goal });
      if (!frame.current) frame.current = requestAnimationFrame(tick);
    }, delay);
  }
  function position(f: Flight, distance: number) {
    let left = Math.max(0, distance);
    for (const leg of f.legs) {
      if (left <= leg.len) return leg.el.getPointAtLength(left);
      left -= leg.len;
    }
    const last = f.legs[f.legs.length - 1];
    return last.el.getPointAtLength(last.len);
  }
  function tick(now: number) {
    const scale = (canvas.current?.clientWidth || W) / W;
    flights.current = flights.current.filter(f => {
      const travelled = (now - f.t0) / 1000 * f.speed;
      let edge = 0;
      for (const leg of f.legs) {
        edge += leg.len;
        if (leg.arrive && travelled >= edge && !leg.done) { leg.done = true; mark(leg.arrive, 'hit', 'flash'); }
      }
      const p = position(f, travelled), q = position(f, travelled - 26);
      f.dot.setAttribute('cx', String(p.x)); f.dot.setAttribute('cy', String(p.y));
      f.tail.setAttribute('cx', String(q.x)); f.tail.setAttribute('cy', String(q.y));
      if (f.bubble) f.bubble.style.transform = `translate(${p.x * scale}px,${p.y * scale}px) translate(-50%,calc(-100% - 12px))`;
      if (travelled < f.total + 26) return true;
      if (f.goal) { mark('goal:' + f.goal, 'gulp', 'flash'); mark('goal:' + f.goal, 'target', false); }
      f.dot.remove(); f.tail.remove(); f.legs.forEach(l => l.el.remove());
      if (f.bubble) { const b = f.bubble; b.classList.add('gone'); window.setTimeout(() => b.remove(), 450); }
      return false;
    });
    frame.current = flights.current.length ? requestAnimationFrame(tick) : 0;
  }

  function inbound(m: Msg, delay: number) {
    const legs: Leg[] = [{ d: link('texts', 'queue'), arrive: 'queue' }, { d: through('queue') }, { d: link('queue', 'worker'), arrive: 'worker' },
      { d: through('worker') }, { d: link('worker', 'model'), arrive: 'model' }];
    const goal = goalsRef.current.find(g => g.id === m.goal);
    if (goal) {
      const model = NODES.model;
      legs.push({ d: `M${model.x - model.w / 2},${model.y} L${model.x},${model.y} L${model.x},${model.y + model.h / 2}` }, { d: dive(goal, goal.r) });
    }
    launch(legs, 'in', delay, { msg: m, goal: goal?.id, dest: goal ? goal.outcome : 'Model' });
  }
  function event(e: Evt, delay: number) {
    const from = e.source === 'workflow' ? 'workflows' : 'worker';
    if (e.to === 'model') return launch([{ d: link(from, 'model'), arrive: 'model' }], 'pulse', delay);
    launch([{ d: link('model', e.to), arrive: e.to }], e.failed ? 'fail' : 'pulse', delay);
  }

  function absorb(data: Snapshot) {
    const first = !seen.current;
    const known = seen.current || { events: new Set(), messages: new Set(), runs: new Set() };
    const recent = (at: number, window: number) => data.at - at < window;
    let stagger = 0;
    for (const m of data.messages) {
      if (known.messages.has(m.id)) continue;
      known.messages.add(m.id);
      if (first && !recent(m.at, 1800)) continue;
      // On first load, replay the last few messages so the map shows how work flows.
      if (m.dir === 'in') inbound(m, (stagger += first ? 1600 : 400));
      else launch([{ d: RETURN, arrive: 'texts' }], 'out', (stagger += first ? 1600 : 400), { msg: m, dest: 'you' });
    }
    for (const r of data.workflows) {
      if (known.runs.has(r.id)) continue;
      known.runs.add(r.id);
      launch([{ d: link('watchers', 'queue'), arrive: 'queue' }, { d: through('queue') }, { d: link('queue', 'workflows'), arrive: 'workflows' }], 'watch', (stagger += 200));
    }
    let gap = 0;
    for (const e of data.events) {
      if (known.events.has(e.id)) continue;
      known.events.add(e.id);
      if (first && !recent(e.at, 20)) continue;
      event(e, first ? (gap += 160) : Math.min(1400, Math.max(0, (e.at - (data.at - 1.5)) * 1000)));
    }
    seen.current = known;
  }

  useEffect(() => {
    let alive = true, timer: ReturnType<typeof setTimeout>;
    const abort = new AbortController();
    const isDemo = new URLSearchParams(window.location.search).has('demo');
    setDemo(isDemo);
    async function poll() {
      let delay = 4000;
      try {
        let data: Snapshot;
        if (isDemo) data = demoSnapshot();
        else {
          const response = await fetch('/api/minion/overview', { cache: 'no-store', signal: abort.signal });
          if (response.status === 401) { setAuth(false); if (alive) timer = setTimeout(poll, 2000); return; }
          if (!response.ok) throw new Error();
          data = await response.json();
        }
        if (!alive) return;
        setAuth(true); setOnline(true); setSnap(data);
        // Goals must be laid out before particles dive into them.
        requestAnimationFrame(() => requestAnimationFrame(() => absorb(data)));
        delay = data.live ? 1500 : 4000;
      } catch { if (!alive) return; setOnline(false); setAuth(a => a ?? true); delay = 6000; }
      if (alive) timer = setTimeout(poll, document.hidden ? 15000 : delay);
    }
    poll();
    const escape = (e: KeyboardEvent) => { if (e.key === 'Escape') setTrail([]); };
    window.addEventListener('keydown', escape);
    return () => { alive = false; abort.abort(); clearTimeout(timer); cancelAnimationFrame(frame.current); frame.current = 0; window.removeEventListener('keydown', escape); };
  }, []);

  if (auth === false) return <Chat />;

  const on = new Set<string>();
  if (snap) {
    if (snap.jobs.some(j => j.state === 'queued')) on.add('queue');
    if (snap.jobs.some(j => j.state === 'running' && traceable(j.kind))) on.add('worker');
    if (snap.workflows.length || snap.jobs.some(j => j.state === 'running' && !traceable(j.kind))) { on.add('workflows'); on.add('watchers'); }
    if (snap.live && snap.events.some(e => e.to === 'model' && snap.at - e.at < 60)) on.add('model');
    for (const e of snap.events) if (snap.live && snap.at - e.at < 10) on.add(e.to);
  }
  const focus = goals.find(g => g.id === hover);
  const picked = selected?.type === 'node' ? 'node:' + selected.id : selected?.type === 'goal' ? 'goal:' + selected.id : '';

  return <main data-theme="light" className="ov-shell">
    <header className="ov-bar">
      <div className="ov-mark"><span>m</span>minion<i className={online ? (snap?.live ? 'live' : 'idle') : 'off'} /></div>
      <a href="/minion/chat" className="ov-chat" aria-label="Open chat" title="Chat"><MessageCircle size={18} /></a>
    </header>
    <div className="ov-stage">
      <div className="ov-canvas" ref={canvas}>
        <svg ref={svg} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid meet" role="img" aria-label="Minion system map">
          <defs>
            <filter id="ov-glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="4" /></filter>
            <radialGradient id="ov-orb" cx="35%" cy="30%" r="75%"><stop offset="0" stopColor="#fff" /><stop offset="1" stopColor="#dbe9ff" /></radialGradient>
            <radialGradient id="ov-orb-done" cx="35%" cy="30%" r="75%"><stop offset="0" stopColor="#fff" /><stop offset="1" stopColor="#e9eef2" /></radialGradient>
          </defs>
          <rect className="ov-field" x={FIELD.x} y={FIELD.y} width={FIELD.w} height={FIELD.h} rx={30} />
          <path className="ov-edge ov-return" d={RETURN} />
          {EDGES.map(([a, b]) => <path key={a + b} className={`ov-edge ${on.has(a) && on.has(b) ? 'on' : ''}`} d={link(a, b)} />)}
          <g ref={layer} />
          {Object.entries(NODES).map(([id, n]) => <g key={id} data-node={id} role="button" tabIndex={0} aria-label={n.label}
            className={`ov-node ${TOOLS.includes(id) ? 'tool' : ''} ${on.has(id) ? 'on' : ''} ${picked === 'node:' + id ? 'picked' : ''}`}
            transform={`translate(${n.x - n.w / 2},${n.y - n.h / 2})`} onClick={() => setTrail([{ type: 'node', id }])}
            onKeyDown={e => { if (e.key === 'Enter') setTrail([{ type: 'node', id }]); }}>
            <rect className="ov-halo" x={-6} y={-6} width={n.w + 12} height={n.h + 12} rx={20} />
            <rect className="ov-box" width={n.w} height={n.h} rx={TOOLS.includes(id) ? 12 : 16} />
            <n.Icon x={14} y={n.h / 2 - 9} width={18} height={18} className="ov-icon" />
            <text x={42} y={n.h / 2 + 5}>{n.label}</text>
          </g>)}

          {goals.map(g => <g key={g.id} data-node={'goal:' + g.id} role="button" tabIndex={0} aria-label={g.outcome}
            className={`ov-goal ${g.state} ${g.live ? 'live' : ''} ${picked === 'goal:' + g.id ? 'picked' : ''}`}
            transform={`translate(${g.x},${g.y})`} onMouseEnter={() => setHover(g.id)} onMouseLeave={() => setHover(null)}
            onClick={() => { setHover(null); setTrail([{ type: 'goal', id: g.id }]); }} onKeyDown={e => { if (e.key === 'Enter') setTrail([{ type: 'goal', id: g.id }]); }}>
            {g.live && <circle className="ov-ring" r={g.r + 8} />}
            <circle className="ov-aim" r={g.r + 7} />
            <g className="ov-orb">
              <circle r={g.r} fill={g.state === 'open' ? 'url(#ov-orb)' : 'url(#ov-orb-done)'} />
              {Array.from({ length: Math.min(g.sources, 12) }, (_, i) => {
                const a = i / Math.min(g.sources, 12) * Math.PI * 2 - Math.PI / 2;
                return <circle key={i} className="ov-seed" cx={Math.cos(a) * g.r * .55} cy={Math.sin(a) * g.r * .55} r={2.6} />;
              })}
              {g.state === 'completed' && <Check x={-8} y={-8} width={16} height={16} className="ov-done" />}
            </g>
            <text y={g.r + 22}>{g.outcome.length > 24 ? g.outcome.slice(0, 23) + '…' : g.outcome}</text>
          </g>)}
          {hidden > 0 && <text className="ov-more" x={FIELD.x + FIELD.w - 24} y={FIELD.y + FIELD.h - 18}>+{hidden}</text>}
          {snap && !goals.length && <text className="ov-more" x={FIELD.x + FIELD.w / 2} y={FIELD.y + FIELD.h / 2} textAnchor="middle">no goals yet</text>}
        </svg>
        <div className="ov-bubbles" ref={bubbles} />
        {focus && <div className="ov-tip" style={{ left: `${focus.x / W * 100}%`, top: `${(focus.y - focus.r - 12) / H * 100}%` }}>
          <p>{focus.outcome}</p>
          <div>{Object.entries(focus.actions).flatMap(([state, n]) => Array.from({ length: Math.min(n, 8) }, (_, i) => <span key={state + i} className={`ov-pip ${state}`} title={state} />))}
            <small>{focus.sources} linked</small></div>
        </div>}
      </div>
    </div>
    {selected?.type === 'job'
      ? <div className="ov-trace"><ActivityPanel job={selected.id} onJob={id => setTrail(t => [...t.slice(0, -1), { type: 'job', id }])}
          onClose={() => setTrail(t => t.slice(0, -1))} onExpired={() => setAuth(false)} /></div>
      : selected && snap && <aside className="ov-drawer" aria-label="Details">
          <header>{trail.length > 1 && <button onClick={() => setTrail(t => t.slice(0, -1))} aria-label="Back"><ChevronLeft size={18} /></button>}
            <button className="ov-close" onClick={() => setTrail([])} aria-label="Close"><X size={18} /></button></header>
          <Detail sel={selected} snap={snap} demo={demo} open={open} />
        </aside>}
  </main>;
}

function Detail({ sel, snap, demo, open }: { sel: Selection; snap: Snapshot; demo: boolean; open: (s: Selection) => void }) {
  const goalName = (id: string | null) => snap.goals.find(g => g.id === id)?.outcome;
  if (sel.type === 'msg') {
    const m = sel.msg;
    return <div className="ov-detail">
      <h2>{m.dir === 'in' ? 'Your text' : 'Minion replied'}</h2><time>{when(m.at)}</time>
      <div className={`ov-msg-full ${m.dir}`}>{m.text || '(attachment)'}</div>
      <dl>{m.state && <><dt>Status</dt><dd>{m.state.replaceAll('_', ' ')}</dd></>}
        <dt>Goal</dt><dd>{m.goal ? <button className="ov-chip" onClick={() => open({ type: 'goal', id: m.goal! })}>{goalName(m.goal) || 'Open goal'}</button> : <span className="ov-muted">None linked</span>}</dd></dl>
      {m.job && !demo && <button className="ov-primary" onClick={() => open({ type: 'job', id: m.job! })}><GitBranch size={15} />Execution trace</button>}
    </div>;
  }
  if (sel.type === 'goal') return <GoalView id={sel.id} snap={snap} demo={demo} open={open} />;
  if (sel.type !== 'node') return null;
  const node = NODES[sel.id];
  const header = <><h2><node.Icon size={18} />{node.label}</h2></>;
  if (sel.id === 'texts') return <div className="ov-detail">{header}
    <MessageList messages={[...snap.messages].reverse()} goalName={goalName} open={open} /></div>;
  if (['queue', 'worker', 'workflows', 'watchers'].includes(sel.id)) {
    const jobs = snap.jobs.filter(j => sel.id === 'queue' ? j.state === 'queued' : sel.id === 'worker' ? traceable(j.kind) : !traceable(j.kind));
    const flows = ['workflows', 'watchers'].includes(sel.id) ? snap.workflows : [];
    const events = ['workflows', 'watchers'].includes(sel.id) ? snap.events.filter(e => e.source === 'workflow') : [];
    return <div className="ov-detail">{header}
      {!jobs.length && !flows.length && <p className="ov-empty">Idle right now.</p>}
      {flows.length > 0 && <ul className="ov-list">{flows.map(r => <li key={r.id}><span className={`ov-state ${r.state}`} /><b>{r.workflow}</b><small>{r.node ? `at ${r.node}` : r.state}</small></li>)}</ul>}
      {jobs.length > 0 && <ul className="ov-list">{jobs.map(j => <li key={j.id} className={traceable(j.kind) && !demo ? 'link' : ''} onClick={() => traceable(j.kind) && !demo && open({ type: 'job', id: j.id })}>
        <span className={`ov-state ${j.state}`} /><b>{j.kind.replaceAll('_', ' ')}</b><small>{j.state}{j.started ? ` · ${ago(j.started)}` : ''}</small></li>)}</ul>}
      {events.length > 0 && <EventList events={events} demo={demo} open={open} />}
    </div>;
  }
  const events = snap.events.filter(e => e.to === sel.id);
  return <div className="ov-detail">{header}
    {events.length ? <EventList events={events} demo={demo} open={open} /> : <p className="ov-empty">Nothing in the last few minutes.</p>}</div>;
}

function MessageList({ messages, goalName, open }: { messages: Msg[]; goalName: (id: string | null) => string | undefined; open: (s: Selection) => void }) {
  if (!messages.length) return <p className="ov-empty">No messages yet.</p>;
  return <ul className="ov-msgs">{messages.map(m => <li key={m.id} className={m.dir} onClick={() => open({ type: 'msg', msg: m })}>
    <p>{m.text || '(attachment)'}</p><small>{ago(m.at)}{m.goal && goalName(m.goal) ? ` · → ${goalName(m.goal)}` : ''}</small></li>)}</ul>;
}

function EventList({ events, demo, open }: { events: Evt[]; demo: boolean; open: (s: Selection) => void }) {
  return <ul className="ov-list">{[...events].reverse().map(e => <li key={e.id} className={e.job && !demo ? 'link' : ''} onClick={() => e.job && !demo && open({ type: 'job', id: e.job })}>
    {e.failed ? <AlertTriangle size={13} className="ov-failed" /> : <span className="ov-state done" />}
    <b>{(e.tool || e.to).replaceAll('_', ' ')}{e.op ? ` · ${e.op}` : ''}</b><small>{e.workflow ? `${e.workflow} · ` : ''}{ago(e.at)}</small></li>)}</ul>;
}

function GoalView({ id, snap, demo, open }: { id: string; snap: Snapshot; demo: boolean; open: (s: Selection) => void }) {
  const [detail, setDetail] = useState<GoalDetail | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let alive = true;
    setDetail(null); setError('');
    if (demo) { setDetail(demoGoal(id)); return; }
    fetch(`/api/minion/overview?goal=${encodeURIComponent(id)}`, { cache: 'no-store' }).then(r => r.json().then(d => ({ ok: r.ok, d })))
      .then(({ ok, d }) => { if (alive) ok ? setDetail(d) : setError(d.error || 'Goal unavailable.'); })
      .catch(() => alive && setError('Goal unavailable.'));
    return () => { alive = false; };
  }, [id, demo, snap.goals.find(g => g.id === id)?.updated]); // eslint-disable-line react-hooks/exhaustive-deps
  if (error) return <div className="ov-detail"><p className="ov-empty">{error}</p></div>;
  if (!detail) return <div className="ov-detail"><p className="ov-empty">Loading…</p></div>;
  return <div className="ov-detail">
    <h2 className="ov-goal-title">{detail.outcome}</h2>
    <time><span className={`ov-state ${detail.state}`} />{detail.state} · since {when(detail.created)}</time>
    {detail.actions.length > 0 && <><h3>Actions</h3><ul className="ov-list">{detail.actions.map((a, i) => <li key={i}><span className={`ov-state ${a.state}`} />
      <b>{a.label || a.kind}</b><small>{a.kind}{a.due ? ` · ${when(a.due)}` : ''} · {a.state}</small></li>)}</ul></>}
    {detail.jobs.length > 0 && <><h3>Work</h3><ul className="ov-list">{detail.jobs.map(j => <li key={j.id} className={demo ? '' : 'link'} onClick={() => !demo && open({ type: 'job', id: j.id })}>
      <span className={`ov-state ${j.state}`} /><b>{j.kind.replaceAll('_', ' ')}</b><small>{j.state}{j.created ? ` · ${ago(j.created)}` : ''}</small></li>)}</ul></>}
    <h3>Conversation</h3><MessageList messages={detail.messages} goalName={() => undefined} open={open} />
  </div>;
}
