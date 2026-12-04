import type { Snapshot, GoalDetail, Item, Sight } from './overview';

// Synthetic data for /minion?demo — previews the board without a backend session.
const GOALS = ['Book a court for Saturday', 'Find a birthday gift', 'Track the internship form', 'Plan the trip home',
  'Renew the parking permit', 'Find a quiet cafe', 'Fix the calendar clash', 'Check the package delivery'];
const TEXTS: [string, number][] = [['can you find a court near campus for saturday morning', 0], ['what should i get for a birthday under $40', 1],
  ['remind me to submit the internship form tonight', 2], ['also check if they have one for sunday', 0], ['find me a quiet cafe to work from', 5]];
const SIGHTS: Partial<Sight>[] = [
  { to: 'browser', tool: 'browser_control', op: 'click', url: 'https://courts.example.edu/reserve', reason: 'Open Saturday morning availability', tab: 'a1' },
  { to: 'web', tool: 'read_url', url: 'https://www.reddit.com/r/giftideas/comments/best_under_40' },
  { to: 'google', tool: 'google_read', service: 'gmail', query: 'internship form', items: ['Action required: submit your form — Careers', 'Reminder: deadline Friday — Careers'] },
  { to: 'memory', tool: 'read_memory', name: 'fact:cafe-taste', text: 'likes quiet indie cafes with big tables' },
  { to: 'tasks', tool: 'submit_step', op: 'schedule', text: 'Set a 9pm reminder and a check tomorrow morning for confirmation.' },
  { to: 'reply', tool: 'finish_job', op: 'send_text', text: 'Booked 10am Saturday at the campus courts.' },
  { to: 'goals', tool: 'manage_goal', op: 'open', text: 'Track the internship form' },
];
let state: Snapshot | null = null, seq = 0, tickCount = 0;

export function demoSnapshot(): Snapshot {
  const now = Date.now() / 1000;
  if (!state) state = { at: now, live: true, messages: [], items: [], calls: [], sights: [],
    goals: GOALS.map((outcome, i) => ({ id: 'g' + i, outcome, state: i > 5 ? 'completed' : 'open', created: now - 9000 + i * 600,
      updated: now - 4000 + i * 300, sources: 1 + (i * 3) % 4, actions: { running: 1 }, live: false })) };
  const s = state;
  s.at = now; tickCount++;
  // Each tick advances the pipeline: running → done, queued → running, a new text → queued.
  const running = s.items.find(i => i.state === 'running' && i.kind === 'chat');
  if (running && tickCount % 3 === 0) {
    s.items = s.items.filter(i => i !== running);
    s.messages.push({ id: 'm' + seq++, dir: 'out', at: now, text: 'Done — ' + (s.goals.find(g => g.id === running.goal)?.outcome || 'all set').toLowerCase() + '.', goal: running.goal, state: null, job: running.id });
  }
  const next = s.items.find(i => i.state === 'queued');
  if (!s.items.some(i => i.state === 'running' && i.kind === 'chat') && next) { next.state = 'running'; next.started = now; s.messages.forEach(m => { if (m.job === next.id) m.state = 'running'; }); }
  if (tickCount % 2 === 1) {
    const [text, g] = TEXTS[seq % TEXTS.length];
    const job = 'j' + seq;
    s.messages.push({ id: 'm' + seq++, dir: 'in', at: now, text, goal: 'g' + g, state: 'queued', job });
    s.items.push({ id: job, kind: 'chat', state: 'queued', key: 'g' + g, goal: 'g' + g, created: now, texts: [text] } as Item);
    s.goals[g].sources++;
  }
  const work = s.items.find(i => i.state === 'running' && i.kind === 'chat');
  s.calls = [];
  if (work) {
    const sight = { ...SIGHTS[seq % SIGHTS.length], id: seq++, at: now, job: work.id, key: work.key } as Sight;
    s.sights.push(sight);
    s.calls = tickCount % 2 ? [{ job: work.id, key: work.key, to: 'model', model: 'opus', since: now - 2 }] : [{ job: work.id, key: work.key, to: sight.to, since: now, sight: sight.id }];
  }
  s.items = s.items.filter(i => i.kind !== 'workflow');
  if (tickCount % 5 < 2) {
    s.items.push({ id: 'w1', kind: 'workflow', state: 'running', key: 'gmail', goal: null, workflow: 'gmail-triage', node: 'triage' });
    const sight = { to: 'google', tool: 'google_read', service: 'gmail', query: 'in:inbox newer_than:2h', items: ['Club meeting moved to Thursday — Club'], id: seq++, at: now, job: 'reason:w1:triage', key: 'gmail' } as Sight;
    s.sights.push(sight); s.calls.push({ job: 'reason:w1:triage', key: 'gmail', to: 'google', since: now, sight: sight.id });
  }
  if (!s.items.some(i => i.kind === 'paused')) s.items.push({ id: 'task:p1', kind: 'paused', state: 'waiting', key: 'g2', goal: 'g2', title: 'Sign in to the internship portal', gap: 'waiting for private browser input' });
  s.goals.forEach(g => { g.live = s.items.some(i => i.goal === g.id && i.state === 'running'); });
  s.live = true;
  s.messages = s.messages.slice(-40); s.sights = s.sights.slice(-40);
  return JSON.parse(JSON.stringify(s));
}

export function demoGoal(id: string): GoalDetail {
  const g = state!.goals.find(x => x.id === id)!;
  return { id, outcome: g.outcome, state: g.state, created: g.created, updated: g.updated,
    actions: [{ kind: 'reminder', state: 'running', due: g.updated + 7200, label: 'Text a reminder before it closes' },
      { kind: 'review', state: 'completed', due: null, label: 'Check whether it was confirmed' }],
    messages: state!.messages.filter(m => m.goal === id), jobs: [{ id: 'j1', kind: 'chat', state: 'done', created: g.created }] };
}
