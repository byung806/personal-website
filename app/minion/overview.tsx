'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, LayoutGroup, motion } from 'framer-motion';
import { MessageCircle, LogOut, X, ChevronLeft, GitBranch, AlertTriangle, Check, Pause, Bot, Layers, Workflow, Sparkles, Brain, Mail, Globe,
  AppWindow, NotebookPen, ListChecks, Target, Send, Radar } from 'lucide-react';
import Chat from './chat';
import ActivityPanel from './activity-panel';
import { expireMinionUpdates, watchMinionView } from './live-updates';
import { demoSnapshot, demoGoal } from './overview-demo';
import './overview.css';

type Goal = { id: string; outcome: string; state: string; created: number; updated: number; sources: number; actions: Record<string, number>; live: boolean };
export type Msg = { id: string; dir: 'in' | 'out'; at: number; text: string; goal: string | null; state: string | null; job?: string | null };
export type Item = { id: string; kind: string; state: string; key: string; goal: string | null; created?: number; started?: number | null;
  texts?: string[]; title?: string; workflow?: string; node?: string; gap?: string; expires?: number | null };
export type Call = { job: string; key: string; to: string; model?: string; since: number; sight?: number };
export type Sight = { id: number; at: number; job: string; key: string; to: string; tool: string; op?: string; url?: string; title?: string;
  reason?: string; profile?: string; tab?: string; query?: string; service?: string; account?: string; items?: string[]; name?: string;
  text?: string; done?: boolean; failed?: boolean };
export type Snapshot = { at: number; live: boolean; messages: Msg[]; goals: Goal[]; items: Item[]; calls: Call[]; sights: Sight[] };
export type GoalDetail = { id: string; outcome: string; state: string; created: number; updated: number;
  actions: { kind: string; state: string; due: number | null; label: string }[]; messages: Msg[]; jobs: { id: string; kind: string; state: string; created?: number }[] };
type Selection = { type: 'node'; id: string } | { type: 'goal'; id: string } | { type: 'msg'; msg: Msg } | { type: 'job'; id: string } | { type: 'workflow'; id: string };
type BrowserPreview = { sight: Sight; src?: string; live: boolean };

const TOOLS: [string, string, typeof Bot][] = [['browser', 'Browser', AppWindow], ['web', 'Web', Globe], ['google', 'Google', Mail],
  ['memory', 'Memory', Brain], ['tasks', 'Tasks', ListChecks], ['goals', 'Goals', Target], ['notion', 'Notion', NotebookPen], ['reply', 'Reply', Send]];
const traceable = (kind: string) => ['chat', 'task_review'].includes(kind);
const activeWorkflow = (item: Item) => item.kind === 'workflow' && item.state === 'running';
const ago = (at: number) => { const s = Math.max(0, Date.now() / 1000 - at); return s < 60 ? `${Math.round(s)}s` : s < 3600 ? `${Math.round(s / 60)}m` : s < 86400 ? `${Math.round(s / 3600)}h` : `${Math.round(s / 86400)}d`; };
const when = (at: number) => new Date(at * 1000).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const host = (url?: string) => { try { const u = new URL(url!); return u.hostname.replace(/^www\./, '') + (u.pathname.length > 1 ? u.pathname : ''); } catch { return url || ''; } };
/** Every goal (or standalone task/job) gets its own hue; texts and work inherit it. */
export function hue(key?: string | null) {
  let h = 2166136261;
  for (const c of key || '') h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  h = Math.imul(h ^ (h >>> 15), 2246822507); h ^= h >>> 13;
  return Math.round(((h >>> 0) % 997) / 997 * 360 * 7.0) % 360;
}
const tint = (key?: string | null) => ({ '--h': hue(key) } as React.CSSProperties);
const callOwner = (job: string) => job.startsWith('reason:') ? job.split(':')[1] : job;
const spring = { type: 'spring', stiffness: 380, damping: 34 } as const;

export default function Overview() {
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [auth, setAuth] = useState<boolean | null>(null);
  const [online, setOnline] = useState(true);
  const [trail, setTrail] = useState<Selection[]>([]);
  const [demo, setDemo] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState('');
  const [pulse, setPulse] = useState<Record<string, number>>({});
  const previous = useRef<Item[]>([]);
  const open = (s: Selection) => setTrail(t => [...t, s]);
  const selected = trail[trail.length - 1];
  const browserSight = snap?.sights.findLast(s => s.to === 'browser' && snap.calls.some(c => c.sight === s.id));
  const latestBrowserSight = snap?.sights.findLast(s => s.to === 'browser');
  const browserPreview = useBrowserPreview(browserSight, latestBrowserSight, demo);

  useEffect(() => {
    const isDemo = new URLSearchParams(window.location.search).has('demo');
    setDemo(isDemo);
    function display(data: Snapshot) {
      const now = new Set(data.items.map(i => i.id));
      const finished = previous.current.filter(i => !now.has(i.id) && i.goal);
      if (finished.length) setPulse(p => ({ ...p, ...Object.fromEntries(finished.map(i => [i.goal!, Date.now()])) }));
      previous.current = data.items;
      setAuth(true); setOnline(true); setSnap(data);
    }
    let stop: () => void;
    if (isDemo) {
      display(demoSnapshot());
      const timer = setInterval(() => display(demoSnapshot()), 2000);
      stop = () => clearInterval(timer);
    } else {
      stop = watchMinionView<Snapshot>(() => '/api/minion/overview', { data: display,
        expired: () => { setAuth(false); setSnap(null); previous.current = []; },
        connection: setOnline, error: () => setOnline(false) });
    }
    const escape = (e: KeyboardEvent) => { if (e.key === 'Escape') setTrail([]); };
    window.addEventListener('keydown', escape);
    return () => { stop(); window.removeEventListener('keydown', escape); };
  }, []);

  async function signOut() {
    setSigningOut(true);
    setSignOutError('');
    try {
      const response = await fetch('/api/minion/logout', { method: 'POST' });
      if (!response.ok) throw new Error();
      setTrail([]);
      expireMinionUpdates();
    } catch {
      setSignOutError('Could not sign out. Please try again.');
    } finally {
      setSigningOut(false);
    }
  }

  if (auth === false) return <Chat />;

  return <main data-theme="light" className="ov-shell">
    <header className="ov-bar">
      <div className="ov-mark"><span>m</span>minion<i className={online ? (snap?.items.some(i => i.state === 'running') ? 'live' : 'idle') : 'off'} /></div>
      <div className="ov-bar-actions">
        {signOutError && <span role="alert">{signOutError}</span>}
        <a href="/minion/chat" className="ov-chat" aria-label="Open chat" title="Chat"><MessageCircle size={18} /></a>
        {auth && !demo && <button type="button" className="ov-chat" aria-label="Sign out" title="Sign out" disabled={signingOut} onClick={signOut}><LogOut size={17} /></button>}
      </div>
    </header>
    <div className="ov-stage">{snap && <Board snap={snap} demo={demo} open={s => setTrail([s])} pulse={pulse} browserPreview={browserPreview} />}</div>
    {selected?.type === 'job' || selected?.type === 'workflow'
      ? <div className="ov-trace"><ActivityPanel job={selected.type === 'job' ? selected.id : ''} workflow={selected.type === 'workflow' ? selected.id : undefined} onJob={id => setTrail(t => [...t.slice(0, -1), { type: 'job', id }])}
          onClose={() => setTrail(t => t.slice(0, -1))} onExpired={() => setAuth(false)} /></div>
      : selected && snap && <aside className="ov-drawer" aria-label="Details">
          <header>{trail.length > 1 && <button onClick={() => setTrail(t => t.slice(0, -1))} aria-label="Back"><ChevronLeft size={18} /></button>}
            <button className="ov-close" onClick={() => setTrail([])} aria-label="Close"><X size={18} /></button></header>
          <Detail sel={selected} snap={snap} demo={demo} open={open} browserPreview={browserPreview} />
        </aside>}
  </main>;
}

/* ---------- Flowchart: small blocks with colored dots; hover a dot for detail, click for the drawer ---------- */

type Tip = { anchor: HTMLElement; body: React.ReactNode };

function HoverTip({ anchor, body }: Tip) {
  const element = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const tip = element.current!;
    const place = () => {
      const margin = 8;
      const target = anchor.getBoundingClientRect();
      const { width, height } = tip.getBoundingClientRect();
      const viewport = document.documentElement;
      const clamp = (value: number, limit: number) => Math.max(margin, Math.min(value, limit - margin));
      const below = target.bottom + margin;
      const top = below + height + margin <= viewport.clientHeight || target.top - margin < height
        ? below : target.top - height - margin;
      tip.style.left = `${clamp(target.left + (target.width - width) / 2, viewport.clientWidth - width)}px`;
      tip.style.top = `${clamp(top, viewport.clientHeight - height)}px`;
      tip.style.visibility = !anchor.isConnected || target.right <= 0 || target.left >= viewport.clientWidth ||
        target.bottom <= 0 || target.top >= viewport.clientHeight ? 'hidden' : 'visible';
    };
    place();
    const resize = new ResizeObserver(place);
    resize.observe(tip);
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      resize.disconnect();
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [anchor]);
  return createPortal(<div ref={element} className="ov-tip" role="tooltip">{body}</div>, document.body);
}
const POS: Record<string, [number, number]> = {
  texts: [9, 30], watchers: [9, 70], queue: [25, 50], worker: [41, 30], workflows: [41, 70], waiting: [25, 84],
  model: [57, 50], browser: [73, 6], web: [73, 17], google: [73, 28], memory: [73, 39], notion: [73, 61], tasks: [73, 72], goals: [73, 83], reply: [89, 50],
};
// Make room for the Browser screenshot above the other tool cards.
const PREVIEW_ROWS: Partial<Record<string, number>> = { browser: 11, web: 29, google: 40, memory: 51 };
const EDGES: [string, string, string?][] = [['texts', 'queue'], ['watchers', 'queue'], ['queue', 'worker'], ['queue', 'workflows'], ['worker', 'model'],
  ['workflows', 'model'], ['waiting', 'queue', 'dashed'], ...TOOLS.filter(t => t[0] !== 'reply').map(t => ['model', t[0]] as [string, string]), ['model', 'reply']];

function Board({ snap, demo, open, pulse, browserPreview }: {
  snap: Snapshot; demo: boolean; open: (s: Selection) => void; pulse: Record<string, number>; browserPreview?: BrowserPreview;
}) {
  const flow = useRef<HTMLDivElement>(null);
  const [tip, setTip] = useState<Tip | null>(null);
  const goalName = (id: string | null) => snap.goals.find(g => g.id === id)?.outcome;
  const queued = snap.items.filter(i => i.state === 'queued');
  const working = snap.items.filter(i => i.state === 'running' && traceable(i.kind));
  const flows = snap.items.filter(activeWorkflow);
  const notices = snap.items.filter(i => i.state === 'running' && i.kind !== 'workflow' && !traceable(i.kind));
  const paused = snap.items.filter(i => i.kind === 'paused');
  const models = snap.calls.filter(c => c.to === 'model');
  const live = new Map(snap.calls.filter(c => c.sight).map(c => [c.sight!, c]));
  const browserDetail = snap.sights.findLast(s => s.to === 'browser' && live.has(s.id)) || browserPreview?.sight ||
    snap.sights.findLast(s => s.to === 'browser');
  // Blocks hold only what is there right now: a text leaves Texts once a worker picks it up.
  const inbound = snap.messages.filter(m => m.dir === 'in');
  const fresh = (s: Sight) => snap.at - s.at < 120;
  // A block-to-block move is one event: a single dot travels the connecting edge once.
  const seenItems = useRef<Map<string, Item> | null>(null);
  const seenSights = useRef<Set<number> | null>(null);
  const animationTimers = useRef(new Set<ReturnType<typeof setTimeout>>());
  useEffect(() => {
    const timers = animationTimers.current;
    return () => { timers.forEach(clearTimeout); timers.clear(); };
  }, []);
  const [shots, setShots] = useState<{ id: string; route: string[]; h: number }[]>([]);
  useEffect(() => {
    const before = seenItems.current;
    seenItems.current = new Map(snap.items.map(i => [i.id, i]));
    const previousSights = seenSights.current;
    seenSights.current = new Set(snap.sights.map(sight => sight.id));
    if (!before || !previousSights) return;
    const added: { id: string; route: string[]; h: number }[] = [];
    for (const i of snap.items) {
      const was = before.get(i.id), h = hue(i.key);
      const from = i.kind === 'chat' ? 'texts' : i.kind === 'task_review' ? 'waiting' : 'watchers';
      const to = traceable(i.kind) ? 'worker' : 'workflows';
      if (!traceable(i.kind) && i.kind !== 'workflow') continue;
      if (!was && i.state === 'queued') added.push({ id: i.id + 'q', route: [from, 'queue'], h });
      else if (!was && i.state === 'running') added.push({ id: i.id + 'r', route: [from, 'queue', to], h });
      else if (was?.state === 'queued' && i.state === 'running') added.push({ id: i.id + 'r', route: ['queue', to], h });
    }
    for (const sight of snap.sights) {
      if (sight.done && !previousSights.has(sight.id) && snap.at - sight.at < 10 && TOOLS.some(([id]) => id === sight.to)) {
        added.push({ id: `sight:${sight.id}`, route: ['model', sight.to], h: hue(sight.key) });
      }
    }
    if (!added.length) return;
    setShots(x => [...x, ...added]);
    const ids = new Set(added.map(a => a.id));
    const timer = setTimeout(() => {
      animationTimers.current.delete(timer);
      setShots(x => x.filter(a => !ids.has(a.id)));
    }, 1600);
    animationTimers.current.add(timer);
  }, [snap.items, snap.sights, snap.at]);
  // New texts fly in from the left to Texts; sent replies leave Reply as a small bubble flying off to the right.
  const sent = useRef<Set<string> | null>(null);
  const [flying, setFlying] = useState<{ id: string; key: string; dir: 'in' | 'out' }[]>([]);
  useEffect(() => {
    if (!sent.current) { sent.current = new Set(snap.messages.map(m => m.id)); return; }
    const added = snap.messages.filter(m => !sent.current!.has(m.id));
    added.forEach(m => sent.current!.add(m.id));
    if (!added.length) return;
    setFlying(f => [...f, ...added.map(m => ({ id: m.id, key: m.goal || m.job || m.id, dir: m.dir }))]);
    const ids = new Set(added.map(m => m.id));
    const timer = setTimeout(() => {
      animationTimers.current.delete(timer);
      setFlying(f => f.filter(x => !ids.has(x.id)));
    }, 2200);
    animationTimers.current.add(timer);
  }, [snap.messages]);
  const openItem = (i: Item) => i.kind === 'workflow' && !demo ? open({ type: 'workflow', id: i.id })
    : traceable(i.kind) && !demo ? open({ type: 'job', id: i.id })
    : i.goal ? open({ type: 'goal', id: i.goal })
    : open({ type: 'node', id: i.kind === 'paused' ? 'waiting' : i.kind === 'workflow' ? 'workflows' : 'watchers' });
  const show = (e: React.SyntheticEvent<HTMLElement>, body: React.ReactNode) => setTip({ anchor: e.currentTarget, body });
  const hide = () => setTip(null);
  const itemTip = (i: Item) => <div className="ov-tipcard" style={tint(i.key)}>
    {i.kind === 'workflow' ? <><b>{i.workflow}</b>{i.node && <span className="ov-step">{i.node}</span>}</> : <JobFace item={i} goalName={goalName} />}
    {i.gap && <small className="ov-gap">{i.gap}</small>}</div>;
  const sightTip = (s: Sight) => <div className="ov-tipcard wide" style={tint(s.key)}><SightRow sight={s} call={live.get(s.id)} /></div>;
  const dot = (key: string, cls: string, onTip: React.ReactNode, onClick: () => void, extra: Record<string, string> = {}, layoutId?: string, uid?: string) =>
    <motion.button key={uid || layoutId || key + cls} layoutId={layoutId} className={`ov-dot ${cls}`} style={tint(key)} {...extra} transition={spring}
      initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0, opacity: 0 }}
      onMouseEnter={e => show(e, onTip)} onMouseLeave={hide} onFocus={e => show(e, onTip)} onBlur={hide}
      aria-label={(extra['aria-label'] as string) || 'Details'} onClick={e => { e.stopPropagation(); hide(); onClick(); }} />;

  const latestIn = inbound[inbound.length - 1];
  const nodes: Record<string, { summary?: string; hot?: boolean; dots: React.ReactNode[] }> = {
    // A text becomes a queued job the moment it arrives, so Texts is only the entry point: no dots, just the newest text briefly.
    texts: { summary: latestIn && snap.at - latestIn.at < 30 ? latestIn.text : undefined, hot: !!latestIn && snap.at - latestIn.at < 30, dots: [] },
    watchers: { summary: notices[0]?.title, hot: notices.length > 0, dots: [] },
    queue: { summary: queued.length ? `${queued.length} waiting` : undefined, hot: queued.length > 0,
      dots: queued.map(i => dot(i.key, 'queued', itemTip(i), () => openItem(i), { 'aria-label': i.texts?.[0] || i.workflow || i.title || i.kind }, undefined, i.id)) },
    worker: { summary: working[0] ? (working[0].texts?.[0] || working[0].title) : undefined, hot: working.length > 0,
      dots: working.map(i => dot(i.key, 'running', itemTip(i), () => openItem(i), { 'data-item': i.id, 'aria-label': i.texts?.[0] || i.workflow || i.title || i.kind }, undefined, i.id)) },
    workflows: { summary: flows.map(f => f.workflow || f.title).filter(Boolean).join(', '), hot: flows.length > 0,
      dots: flows.map(i => dot(i.key, i.state, itemTip(i), () => openItem(i), { 'data-item': i.id, 'aria-label': i.texts?.[0] || i.workflow || i.title || i.kind }, undefined, i.id)) },
    waiting: { summary: paused[0]?.gap, dots: paused.map(i => dot(i.key, 'paused', itemTip(i), () => openItem(i), { 'aria-label': i.texts?.[0] || i.title || i.kind }, undefined, i.id)) },
    model: { summary: models[0]?.model, hot: models.length > 0, dots: models.map(c => dot(c.key, 'running', <div className="ov-tipcard" style={tint(c.key)}>
      <b>{c.model || 'model'}</b><small>thinking for {ago(c.since)}</small></div>, () => open({ type: 'node', id: 'model' }), { 'data-call': c.job }, undefined, 'call' + c.job)) },
  };
  for (const [id] of TOOLS) {
    const sights = snap.sights.filter(s => s.to === id && live.has(s.id));
    const last = [...snap.sights].reverse().find(s => s.to === id && fresh(s));
    nodes[id] = { hot: sights.length > 0, summary: last && (last.url ? host(last.url) : last.query || last.name || last.text || last.op),
      dots: sights.map(s => dot(s.key, `${live.has(s.id) ? 'running' : 'seen'} ${s.failed ? 'failed' : ''}`, sightTip(s),
        () => open({ type: 'node', id }), live.has(s.id) ? { 'data-call': live.get(s.id)!.job } : {}, undefined, 'sight' + s.id)) };
  }
  const label = (id: string) => [...TOOLS, ['texts', 'Texts', MessageCircle], ['watchers', 'Watchers', Radar], ['queue', 'Queue', Layers], ['worker', 'Chat worker', Bot],
    ['workflows', 'Workflows', Workflow], ['waiting', 'Waiting', Pause], ['model', 'Model', Sparkles]].find(t => t[0] === id) as [string, string, typeof Bot];

  const hasPreview = !!browserPreview?.src;
  return <div className={`ov-board${hasPreview ? ' with-browser-preview' : ''}`}>
    <div className="ov-flow" ref={flow}>
      <LayoutGroup>
        {Object.entries(POS).map(([id, [x, y]]) => {
          const n = nodes[id], [, name, Icon] = label(id);
          if (id === 'waiting' && !paused.length) return null;
          const hoverBrowser = id === 'browser' && browserDetail;
          const openNode = () => { hide(); open({ type: 'node', id }); };
          const row = hasPreview ? PREVIEW_ROWS[id] ?? y : y;
          return <section key={id} data-node={id} className={`ov-node ${n.hot ? 'hot' : ''}`} style={{ left: `${x}%`, top: `${row}%` }}
            onClick={openNode}
            tabIndex={hoverBrowser ? 0 : undefined}
            onMouseEnter={hoverBrowser ? e => show(e, sightTip(hoverBrowser)) : undefined} onMouseLeave={hoverBrowser ? hide : undefined}
            onFocus={hoverBrowser ? e => { if (e.currentTarget === e.target) show(e, sightTip(hoverBrowser)); } : undefined}
            onBlur={hoverBrowser ? hide : undefined}
            onKeyDown={hoverBrowser ? e => {
              if (e.currentTarget === e.target && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); openNode(); }
            } : undefined}>
            <h3><Icon size={13} />{name}</h3>
            {id === 'browser' && browserPreview?.src && <BrowserPeek preview={browserPreview} demo={demo} compact />}
            {id !== 'browser' && n.summary && <p className="ov-summary">{n.summary}</p>}
            {n.dots.length > 0 && <div className={`ov-dots ${id === 'queue' ? 'line' : ''}`}><AnimatePresence initial={false}>{n.dots}</AnimatePresence></div>}
          </section>;
        })}
      </LayoutGroup>
      {flying.map(f => <span key={f.id} className={`ov-fly ${f.dir}`} style={{ ...tint(f.key),
        left: f.dir === 'out' ? `${POS.reply[0] + 3}%` : `${POS.texts[0] - 8}%`, top: `${f.dir === 'out' ? POS.reply[1] : POS.texts[1]}%` }} />)}
      <Edges flow={flow} traffic={traffic(snap)} shots={shots} />
    </div>
    <section className="ov-goals" aria-label="Goals">
      <h3><Target size={13} />Goals</h3>
      {snap.goals.filter(g => g.state === 'open').sort((a, b) => b.updated - a.updated).map(g => {
        const busy = g.live || snap.items.some(i => i.goal === g.id && i.state === 'running');
        const goalTip = <div className="ov-tipcard" style={tint(g.id)}><b>{g.outcome}</b>
          <small>{busy ? 'being worked on · ' : ''}{g.sources} linked</small></div>;
        return <motion.button layout key={g.id + (pulse[g.id] || '')} className={`ov-goal ${busy ? 'live' : ''}`} style={tint(g.id)} aria-label={g.outcome}
          initial={pulse[g.id] ? { scale: 1.2 } : false} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 300, damping: 12 }}
          onClick={() => { hide(); open({ type: 'goal', id: g.id }); }} onMouseEnter={e => show(e, goalTip)}
          onMouseLeave={hide} onFocus={e => show(e, goalTip)} onBlur={hide} />;
      })}
      {!snap.goals.some(g => g.state === 'open') && <p className="ov-empty">No open goals.</p>}
    </section>
    {tip && <HoverTip {...tip} />}
  </div>;
}

/** Edges with an ongoing exchange right now, in each job's color. Only live calls count: a worker waiting on
 * the model, or the model using a tool (dots run both ways, since results come back). Moves between blocks are
 * shown by the dots themselves, not by edges. */
function traffic(snap: Snapshot) {
  const flows: Record<string, Set<string>> = {};
  const add = (a: string, b: string, key: string) => (flows[a + '>' + b] ||= new Set()).add(key);
  const items = new Map(snap.items.map(i => [i.id, i]));
  for (const c of snap.calls) {
    const owner = items.get(callOwner(c.job));
    const from = c.job.startsWith('reason:') || (owner && !traceable(owner.kind)) ? 'workflows' : 'worker';
    if (c.to === 'model') {
      if (c.job.startsWith('reason:') || (owner && traceable(owner.kind))) add(from, 'model', c.key);
    } else add('model', c.to, c.key);
  }
  return Object.fromEntries(Object.entries(flows).map(([k, v]) => [k, Array.from(v).map(hue)]));
}

/** Flowchart edges between blocks; edges carrying work light up with moving dots in each job's color. */
function Edges({ flow, traffic, shots }: { flow: React.RefObject<HTMLDivElement>; traffic: Record<string, number[]>; shots: { id: string; route: string[]; h: number }[] }) {
  const [paths, setPaths] = useState<{ d: string; key: string; hues: number[]; cls: string }[]>([]);
  useLayoutEffect(() => {
    let frame = 0, last = '';
    const curve = (a: DOMRect, b: DOMRect, base: DOMRect) => {
      const down = b.top > a.bottom + 4 && Math.abs(b.left + b.width / 2 - a.left - a.width / 2) < 60;
      if (down) { const x = a.left + a.width / 2 - base.left; return `M${x},${a.bottom - base.top} L${x},${b.top - base.top}`; }
      const up = b.bottom < a.top - 4 && Math.abs(b.left + b.width / 2 - a.left - a.width / 2) < 60;
      if (up) { const x = a.left + a.width / 2 - base.left; return `M${x},${a.top - base.top} L${x},${b.bottom - base.top}`; }
      const x1 = a.right - base.left, y1 = a.top + a.height / 2 - base.top, x2 = b.left - base.left, y2 = b.top + b.height / 2 - base.top;
      const dx = Math.max(24, (x2 - x1) / 2);
      return `M${x1},${y1} C${x1 + dx},${y1} ${x2 - dx},${y2} ${x2},${y2}`;
    };
    const draw = () => {
      const root = flow.current;
      if (root) {
        const base = root.getBoundingClientRect();
        const box = (id: string) => root.querySelector(`[data-node="${id}"]`)?.getBoundingClientRect();
        const next = EDGES.flatMap(([a, b, cls]) => { const ra = box(a), rb = box(b);
          return ra && rb ? [{ d: curve(ra, rb, base), key: a + '>' + b, hues: traffic[a + '>' + b] || [], cls: cls || '' }] : []; });
        const signature = JSON.stringify(next);
        if (signature !== last) { last = signature; setPaths(next); }
      }
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [flow, traffic]);
  // Busy edges sit on top; each color is a stream of dots, phase-shifted so several jobs interleave on one edge.
  return <svg className="ov-edges" aria-hidden="true">{[...paths].sort((a, b) => a.hues.length - b.hues.length).map(p => <g key={p.key}>
    <path className={`edge ${p.cls} ${p.hues.length ? 'busy' : ''}`} d={p.d} style={p.hues.length ? { '--h': p.hues[0] } as React.CSSProperties : undefined} />
    {p.hues.map((h, i) => <path key={h} className="flowdots" d={p.d} style={{ '--h': h, '--n': p.hues.length, '--i': i } as React.CSSProperties} />)}
    {p.key.startsWith('model>') && p.key !== 'model>reply' && p.hues.map((h, i) => <path key={'back' + h} className="flowdots back" d={p.d} style={{ '--h': h, '--n': p.hues.length, '--i': i } as React.CSSProperties} />)}
  </g>)}
    {shots.map(shot => {
      // Chain the route's edges into one path; the dot passes beneath the blocks between them.
      const d = shot.route.slice(1).map((b, i) => paths.find(p => p.key === shot.route[i] + '>' + b)?.d).filter(Boolean).join(' ');
      return d ? <circle key={shot.id} r={4.5} className="shot" style={{ '--h': shot.h } as React.CSSProperties}>
        <animateMotion dur={`${0.55 * (shot.route.length - 1)}s`} fill="freeze" path={d} begin="indefinite"
          ref={el => { if (el && !el.dataset.played) { el.dataset.played = '1'; (el as unknown as SVGAnimationElement).beginElement(); } }} />
      </circle> : null;
    })}</svg>;
}

function JobFace({ item, goalName }: { item: Item; goalName: (id: string | null) => string | undefined }) {
  return <>
    {item.texts?.length ? item.texts.slice(-3).map((t, i) => <p key={i} className="ov-quote">{t}</p>) : <b>{item.title || item.kind.replaceAll('_', ' ')}</b>}
    <small>{item.kind === 'task_review' ? 'continuing task' : item.kind.replaceAll('_', ' ')}{item.goal && goalName(item.goal) ? ` · → ${goalName(item.goal)}` : ''}
      {item.started ? ` · ${ago(item.started)}` : ''}</small>
  </>;
}

function SightRow({ sight: s, call, compact }: { sight: Sight; call?: Call; compact?: boolean }) {
  const main = s.url ? host(s.url) : s.query || s.name || s.text || s.op || s.tool.replaceAll('_', ' ');
  return <div className={`ov-sight ${call ? 'live' : ''} ${s.failed ? 'failed' : ''}`} style={tint(s.key)} data-call={call?.job}>
    <span className="ov-sight-main">{s.op && (s.url || s.query) ? <i>{s.op}</i> : null}{main}</span>
    {!compact && s.title && <span className="ov-sight-sub">{s.title}</span>}
    {s.items?.length ? <span className="ov-sight-sub">{(compact ? s.items.slice(0, 2) : s.items).join(' · ')}</span> : null}
    {compact && s.reason && <span className="ov-sight-sub">{s.reason}</span>}
  </div>;
}

const PREVIEW_IDLE_MS = 30_000;

function useBrowserPreview(active: Sight | undefined, latest: Sight | undefined, demo: boolean): BrowserPreview | undefined {
  const live = !!active;
  const latestId = latest?.id;
  const latestAt = latest?.at;
  const wasLive = useRef(false);
  const [recentId, setRecentId] = useState<number>();
  const [frame, setFrame] = useState<{ sight: Sight; src: string }>();

  useLayoutEffect(() => {
    const justStopped = wasLive.current && !live;
    wasLive.current = live;
    if (live) return;
    const remaining = justStopped ? PREVIEW_IDLE_MS : (latestAt ?? 0) * 1000 + PREVIEW_IDLE_MS - Date.now();
    if (latestId === undefined || remaining <= 0) {
      setRecentId(undefined);
      return;
    }
    setRecentId(latestId);
    const timer = window.setTimeout(() => setRecentId(undefined), remaining);
    return () => window.clearTimeout(timer);
  }, [live, latestAt, latestId]);

  // Keep the capture alive on the first idle render, before its expiry is armed.
  const visible = live || (latestId !== undefined && (wasLive.current || recentId === latestId));
  const sight = visible ? active || latest : undefined;
  const { id, profile, tab } = sight || {};
  const failed = sight?.failed === true;
  const currentSight = useRef(sight);
  useLayoutEffect(() => { currentSight.current = sight; }, [sight]);
  useEffect(() => {
    if (!visible) setFrame(undefined);
  }, [visible]);
  const frameSrc = frame?.src;
  useEffect(() => () => { if (frameSrc) URL.revokeObjectURL(frameSrc); }, [frameSrc]);

  useEffect(() => {
    if (demo || id === undefined || !tab || failed) return;
    const abort = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(`/api/minion/browser-shot?profile=${encodeURIComponent(profile || 'default')}&tab=${encodeURIComponent(tab)}`,
          { cache: 'no-store', signal: abort.signal });
        if (!response.ok) return;
        const blob = await response.blob();
        const captured = currentSight.current;
        if (abort.signal.aborted || captured?.id !== id) return;
        setFrame({ sight: captured, src: URL.createObjectURL(blob) });
      } catch { /* screenshot unavailable */ }
    }, 350);
    return () => {
      abort.abort();
      clearTimeout(timer);
    };
  }, [id, profile, tab, demo, failed]);
  if (demo) return active && { sight: active, live };
  if (!visible || !frame) return;
  return { src: frame.src, sight: sight?.id === frame.sight.id ? sight : frame.sight, live };
}

function BrowserPeek({ preview: { sight, src, live }, demo, compact }: { preview: BrowserPreview; demo: boolean; compact?: boolean }) {
  return <div className={`ov-screen ${live ? 'live' : ''} ${compact ? 'compact' : 'large'}`} style={tint(sight.key)}>
    {!compact && <div className="ov-screen-bar"><i /><i /><i /><span>{sight.url ? host(sight.url) : sight.title || sight.profile}</span></div>}
    {src ? <img src={src} alt="What Minion's browser shows" /> : demo && <div className="ov-screen-blank">live screenshot</div>}
  </div>;
}

/* ---------- Drawer ---------- */

function Detail({ sel, snap, demo, open, browserPreview }: {
  sel: Selection; snap: Snapshot; demo: boolean; open: (s: Selection) => void; browserPreview?: BrowserPreview;
}) {
  const goalName = (id: string | null) => snap.goals.find(g => g.id === id)?.outcome;
  const isWorkflowList = sel.type === 'node' && sel.id === 'workflows';
  const [, refreshWorkflowList] = useState(0);
  const now = Date.now() / 1000;
  const workflows = isWorkflowList ? snap.items.filter(item => item.kind === 'workflow' && item.state !== 'queued' &&
    (item.expires == null || item.expires > now)) : [];
  const nextExpiry = Math.min(...workflows.flatMap(item => item.expires == null ? [] : [item.expires]));
  useEffect(() => {
    if (!Number.isFinite(nextExpiry)) return;
    const timer = window.setTimeout(() => refreshWorkflowList(n => n + 1), Math.max(0, nextExpiry * 1000 - Date.now()));
    return () => window.clearTimeout(timer);
  }, [nextExpiry]);
  if (sel.type === 'msg') {
    const m = sel.msg;
    return <div className="ov-detail" style={tint(m.goal || m.job)}>
      <h2>{m.dir === 'in' ? 'Your text' : 'Minion replied'}</h2><time>{when(m.at)}</time>
      <div className={`ov-msg-full ${m.dir}`}>{m.text || '(attachment)'}</div>
      <dl>{m.state && <><dt>Status</dt><dd>{m.state.replaceAll('_', ' ')}</dd></>}
        <dt>Goal</dt><dd>{m.goal ? <button className="ov-chip" onClick={() => open({ type: 'goal', id: m.goal! })}>{goalName(m.goal) || 'Open goal'}</button> : <span className="ov-muted">None linked</span>}</dd></dl>
      {m.job && !demo && <button className="ov-primary" onClick={() => open({ type: 'job', id: m.job! })}><GitBranch size={15} />Execution trace</button>}
    </div>;
  }
  if (sel.type === 'goal') return <GoalView id={sel.id} snap={snap} demo={demo} open={open} />;
  if (sel.type !== 'node') return null;
  const tool = TOOLS.find(t => t[0] === sel.id);
  if (tool) {
    const sights = snap.sights.filter(s => s.to === sel.id);
    const live = new Set(snap.calls.map(c => c.sight));
    const ToolIcon = tool[2];
    return <div className="ov-detail"><h2><ToolIcon size={18} />{tool[1]}</h2>
      {sel.id === 'browser' && browserPreview && (browserPreview.src || demo) && <BrowserPeek preview={browserPreview} demo={demo} />}
      {sights.length ? <ul className="ov-sights">{[...sights].reverse().map(s => <li key={s.id} style={tint(s.key)}
        className={s.job && traceable(snap.items.find(i => i.id === s.job)?.kind || 'chat') && !demo && !s.job.startsWith('reason:') ? 'link' : ''}
        onClick={() => !demo && !s.job.startsWith('reason:') && open({ type: 'job', id: s.job })}>
        <header>{s.failed ? <AlertTriangle size={13} className="ov-failed" /> : live.has(s.id) ? <span className="ov-think" /> : <span className="ov-state done" />}
          <b>{s.tool.replaceAll('_', ' ')}{s.op ? ` · ${s.op}` : ''}</b><small>{ago(s.at)}</small></header>
        {s.url && <a href={s.url} target="_blank" rel="noopener noreferrer" onClick={e => e.stopPropagation()}>{host(s.url)}</a>}
        {s.title && <p>{s.title}</p>}
        {(s.query || s.name) && <p className="ov-code">{[s.service, s.account, s.query || s.name].filter(Boolean).join(' · ')}</p>}
        {s.reason && <p className="ov-reason">{s.reason}</p>}
        {s.text && <p>{s.text}</p>}
        {s.items && <ul>{s.items.map((x, i) => <li key={i}>{x}</li>)}</ul>}
      </li>)}</ul> : <p className="ov-empty">Nothing in the last 30 minutes.</p>}
    </div>;
  }
  const lists: Record<string, Item[]> = {
    queue: snap.items.filter(i => i.state === 'queued'),
    worker: snap.items.filter(i => i.state === 'running' && traceable(i.kind)),
    workflows,
    watchers: snap.items.filter(i => i.kind !== 'workflow' && !traceable(i.kind) && i.state === 'running'),
    waiting: snap.items.filter(i => i.kind === 'paused'),
  };
  if (sel.id === 'texts') return <div className="ov-detail"><h2>Texts</h2>
    <MessageList messages={[...snap.messages].reverse()} goalName={goalName} open={open} /></div>;
  if (sel.id === 'model') return <div className="ov-detail"><h2>Model</h2>
    {snap.calls.filter(c => c.to === 'model').map(c => <div key={c.job} className="ov-job running" style={tint(c.key)}><b>{c.model}</b><small>thinking for {ago(c.since)}</small></div>)}
    {!snap.calls.some(c => c.to === 'model') && <p className="ov-empty">No model call in flight.</p>}</div>;
  const items = lists[sel.id] || [];
  return <div className="ov-detail"><h2>{{ queue: 'Queue', worker: 'Chat worker', workflows: 'Workflows', waiting: 'Waiting', watchers: 'Watchers' }[sel.id]}</h2>
    {items.length ? items.map(item => item.kind === 'workflow' ?
      <button type="button" key={item.id} className={`ov-job ${item.state}`} style={tint(item.key)}
        disabled={demo} onClick={() => open({ type: 'workflow', id: item.id })}>
        <b>{item.workflow}</b><small>{item.state}{item.node && ` · ${item.node}`}</small>
      </button> : <div key={item.id} className={`ov-job ${item.state}`} style={tint(item.key)}
      onClick={() => traceable(item.kind) && !demo ? open({ type: 'job', id: item.id }) : item.goal && open({ type: 'goal', id: item.goal })}>
      <JobFace item={item} goalName={goalName} />
      {item.gap && <small>{item.gap}</small>}
    </div>) : <p className="ov-empty">{sel.id === 'workflows' ? 'No active or recent runs.' : 'Nothing here right now.'}</p>}</div>;
}

function MessageList({ messages, goalName, open }: { messages: Msg[]; goalName: (id: string | null) => string | undefined; open: (s: Selection) => void }) {
  if (!messages.length) return <p className="ov-empty">No messages yet.</p>;
  return <ul className="ov-msgs">{messages.map(m => <li key={m.id} className={m.dir} style={tint(m.goal || m.job)} onClick={() => open({ type: 'msg', msg: m })}>
    <p>{m.text || '(attachment)'}</p><small>{ago(m.at)}{m.goal && goalName(m.goal) ? ` · → ${goalName(m.goal)}` : ''}</small></li>)}</ul>;
}

function GoalView({ id, snap, demo, open }: { id: string; snap: Snapshot; demo: boolean; open: (s: Selection) => void }) {
  const [detail, setDetail] = useState<GoalDetail | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    const abort = new AbortController();
    setError('');
    if (demo) { setDetail(demoGoal(id)); return; }
    fetch(`/api/minion/overview?goal=${encodeURIComponent(id)}`, { cache: 'no-store', signal: abort.signal })
      .then(r => r.json().then(d => ({ ok: r.ok, d })))
      .then(({ ok, d }) => { if (!abort.signal.aborted) ok ? setDetail(d) : setError(d.error || 'Goal unavailable.'); })
      .catch(() => { if (!abort.signal.aborted) setError('Goal unavailable.'); });
    return () => abort.abort();
  }, [id, demo, snap.goals.find(g => g.id === id)?.updated]); // eslint-disable-line react-hooks/exhaustive-deps
  if (error) return <div className="ov-detail"><p className="ov-empty">{error}</p></div>;
  if (!detail || detail.id !== id) return <div className="ov-detail"><p className="ov-empty">Loading…</p></div>;
  const working = snap.items.filter(i => i.goal === id);
  return <div className="ov-detail" style={tint(id)}>
    <h2 className="ov-goal-title"><span className="ov-orb small" />{detail.outcome}</h2>
    <time><span className={`ov-state ${detail.state}`} />{detail.state} · since {when(detail.created)}</time>
    {working.length > 0 && <><h3>Happening now</h3>{working.map(i => <div key={i.id} className={`ov-job ${i.state}`} style={tint(i.key)}
      onClick={() => traceable(i.kind) && !demo && open({ type: 'job', id: i.id })}><JobFace item={i} goalName={() => undefined} /></div>)}</>}
    {detail.actions.length > 0 && <><h3>Actions</h3><ul className="ov-list">{detail.actions.map((a, i) => <li key={i}><span className={`ov-state ${a.state}`} />
      <b>{a.label || a.kind}</b><small>{a.kind}{a.due ? ` · ${when(a.due)}` : ''} · {a.state}</small></li>)}</ul></>}
    {detail.jobs.length > 0 && <><h3>Work</h3><ul className="ov-list">{detail.jobs.map(j => <li key={j.id} className={demo ? '' : 'link'} onClick={() => !demo && open({ type: 'job', id: j.id })}>
      <span className={`ov-state ${j.state}`} /><b>{j.kind.replaceAll('_', ' ')}</b><small>{j.state}{j.created ? ` · ${ago(j.created)}` : ''}</small></li>)}</ul></>}
    <h3>Conversation</h3><MessageList messages={detail.messages} goalName={() => undefined} open={open} />
  </div>;
}
