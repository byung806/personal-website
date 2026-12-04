'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { MessageCircle, Check } from 'lucide-react';
import Chat from './chat';
import { W, H, NODES, TOOLS, EDGES, RETURN, FIELD, MAX_GOALS, link, through, radius, goalSpot, dive } from './overview-map';
import { demoSnapshot } from './overview-demo';
import './overview.css';

type Goal = { id: string; outcome: string; state: string; created: number; updated: number; sources: number; actions: Record<string, number>; live: boolean };
type Msg = { id: string; dir: 'in' | 'out'; at: number; text: string; goal: string | null; state: string | null };
type Evt = { id: number; at: number; to: string; failed: boolean; source: 'worker' | 'workflow' };
export type Snapshot = { at: number; live: boolean; jobs: { id: string; kind: string; state: string }[];
  workflows: { id: string; workflow: string; state: string }[]; events: Evt[]; messages: Msg[]; goals: Goal[] };

type Leg = { d: string; arrive?: string };
const SPEED = 520; // viewBox units per second

export default function Overview() {
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [auth, setAuth] = useState<boolean | null>(null);
  const [online, setOnline] = useState(true);
  const [hover, setHover] = useState<string | null>(null);
  const layer = useRef<SVGGElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const seen = useRef<{ events: Set<number>; messages: Set<string>; runs: Set<string> } | null>(null);
  const flights = useRef<{ legs: { el: SVGPathElement; len: number; arrive?: string }[]; total: number; t0: number; dot: SVGCircleElement; tail: SVGCircleElement; goal?: string }[]>([]);
  const frame = useRef(0);

  const goals = useMemo(() => {
    if (!snap) return [];
    const open = snap.goals.filter(g => g.state === 'open').sort((a, b) => Number(b.live) - Number(a.live) || b.updated - a.updated);
    const done = snap.goals.filter(g => g.state !== 'open').sort((a, b) => b.updated - a.updated);
    return [...open, ...done].slice(0, MAX_GOALS).map((g, i) => ({ ...g, ...goalSpot(i), r: radius(g.sources) }));
  }, [snap]);
  const goalsRef = useRef(goals); goalsRef.current = goals;
  const hidden = snap ? Math.max(0, snap.goals.length - goals.length) : 0;

  // Imperative animation layer: React renders the map; particles never trigger re-renders.
  function flash(id: string, kind = 'hit') {
    const el = svg.current?.querySelector<SVGGElement>(`[data-node="${id}"]`);
    if (!el) return;
    el.classList.remove(kind); void el.getBoundingClientRect(); el.classList.add(kind);
    window.setTimeout(() => el.classList.remove(kind), 1500);
  }
  function launch(legs: Leg[], tone: string, delay = 0, goal?: string) {
    window.setTimeout(() => {
      const g = layer.current;
      if (!g) return;
      const ns = 'http://www.w3.org/2000/svg';
      const paths = legs.map(leg => {
        const el = document.createElementNS(ns, 'path');
        el.setAttribute('d', leg.d); el.setAttribute('class', 'ov-ghost'); g.appendChild(el);
        return { el, len: el.getTotalLength(), arrive: leg.arrive };
      });
      const tail = document.createElementNS(ns, 'circle'), dot = document.createElementNS(ns, 'circle');
      tail.setAttribute('class', `ov-tail ${tone}`); dot.setAttribute('class', `ov-dot ${tone}`);
      g.appendChild(tail); g.appendChild(dot);
      flights.current.push({ legs: paths, total: paths.reduce((s, p) => s + p.len, 0), t0: performance.now(), dot, tail, goal });
      if (!frame.current) frame.current = requestAnimationFrame(tick);
    }, delay);
  }
  function position(f: (typeof flights.current)[number], distance: number) {
    let left = Math.max(0, distance);
    for (const leg of f.legs) {
      if (left <= leg.len) return leg.el.getPointAtLength(left);
      left -= leg.len;
    }
    const last = f.legs[f.legs.length - 1];
    return last.el.getPointAtLength(last.len);
  }
  function tick(now: number) {
    flights.current = flights.current.filter(f => {
      const travelled = (now - f.t0) / 1000 * SPEED;
      // Flash each block as the particle reaches it.
      let edge = 0;
      for (const leg of f.legs) {
        edge += leg.len;
        if (leg.arrive && travelled >= edge && !(leg as { done?: boolean }).done) { (leg as { done?: boolean }).done = true; flash(leg.arrive); }
      }
      const p = position(f, travelled), q = position(f, travelled - 26);
      f.dot.setAttribute('cx', String(p.x)); f.dot.setAttribute('cy', String(p.y));
      f.tail.setAttribute('cx', String(q.x)); f.tail.setAttribute('cy', String(q.y));
      if (travelled < f.total + 26) return true;
      if (f.goal) flash('goal:' + f.goal, 'gulp');
      f.dot.remove(); f.tail.remove(); f.legs.forEach(l => l.el.remove());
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
    launch(legs, 'in', delay, goal?.id);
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
      if (m.dir === 'in') inbound(m, (stagger += first ? 700 : 250));
      else launch([{ d: RETURN, arrive: 'texts' }], 'out', (stagger += 250));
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
    const demo = new URLSearchParams(window.location.search).has('demo');
    async function poll() {
      let delay = 4000;
      try {
        let data: Snapshot;
        if (demo) data = demoSnapshot();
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
    return () => { alive = false; abort.abort(); clearTimeout(timer); cancelAnimationFrame(frame.current); frame.current = 0; };
  }, []);

  if (auth === false) return <Chat />;

  const on = new Set<string>();
  if (snap) {
    if (snap.jobs.some(j => j.state === 'queued')) on.add('queue');
    if (snap.jobs.some(j => j.state === 'running' && ['chat', 'task_review'].includes(j.kind))) on.add('worker');
    if (snap.workflows.length || snap.jobs.some(j => j.state === 'running' && !['chat', 'task_review'].includes(j.kind))) { on.add('workflows'); on.add('watchers'); }
    if (snap.live && snap.events.some(e => e.to === 'model' && snap.at - e.at < 60)) on.add('model');
    for (const e of snap.events) if (snap.live && snap.at - e.at < 10) on.add(e.to);
  }
  const focus = goals.find(g => g.id === hover);

  return <main data-theme="light" className="ov-shell">
    <header className="ov-bar">
      <div className="ov-mark"><span>m</span>minion<i className={online ? (snap?.live ? 'live' : 'idle') : 'off'} /></div>
      <a href="/minion/chat" className="ov-chat" aria-label="Open chat" title="Chat"><MessageCircle size={18} /></a>
    </header>
    <div className="ov-stage">
      <div className="ov-canvas">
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
          {Object.entries(NODES).map(([id, n]) => <g key={id} data-node={id} className={`ov-node ${TOOLS.includes(id) ? 'tool' : ''} ${on.has(id) ? 'on' : ''}`}
            transform={`translate(${n.x - n.w / 2},${n.y - n.h / 2})`}>
            <rect className="ov-halo" x={-6} y={-6} width={n.w + 12} height={n.h + 12} rx={20} />
            <rect className="ov-box" width={n.w} height={n.h} rx={TOOLS.includes(id) ? 12 : 16} />
            <n.Icon x={14} y={n.h / 2 - 9} width={18} height={18} className="ov-icon" />
            <text x={42} y={n.h / 2 + 5}>{n.label}</text>
          </g>)}

          {goals.map(g => <g key={g.id} data-node={'goal:' + g.id} className={`ov-goal ${g.state} ${g.live ? 'live' : ''}`}
            transform={`translate(${g.x},${g.y})`} onMouseEnter={() => setHover(g.id)} onMouseLeave={() => setHover(null)} onClick={() => setHover(hover === g.id ? null : g.id)}>
            {g.live && <circle className="ov-ring" r={g.r + 8} />}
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
          {snap && !goals.length && <Target0 />}
        </svg>
        {focus && <div className="ov-tip" style={{ left: `${focus.x / W * 100}%`, top: `${(focus.y - focus.r - 12) / H * 100}%` }}>
          <p>{focus.outcome}</p>
          <div>{Object.entries(focus.actions).flatMap(([state, n]) => Array.from({ length: Math.min(n, 8) }, (_, i) => <span key={state + i} className={`ov-pip ${state}`} title={state} />))}
            <small>{focus.sources} linked</small></div>
        </div>}
      </div>
    </div>
  </main>;
}

function Target0() {
  return <text className="ov-more" x={FIELD.x + FIELD.w / 2} y={FIELD.y + FIELD.h / 2} textAnchor="middle">no goals yet</text>;
}
