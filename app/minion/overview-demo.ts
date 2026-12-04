import type { Snapshot, GoalDetail } from './overview';

// Synthetic data for /minion?demo — previews the map without a backend session.
const OUTCOMES = ['Book a court for Saturday', 'Find a birthday gift', 'Track the internship form', 'Plan the trip home',
  'Renew the parking permit', 'Summarize the reading', 'Reply to the club email', 'Find a quiet cafe', 'Fix the calendar clash',
  'Check the package delivery'];
const TEXTS = ['can you find a court near campus for saturday morning', 'also check if the rink is open sunday',
  'what should i get for a birthday under $40', 'remind me to submit the internship form tonight', 'is my package arriving today?',
  'find me a quiet cafe to work from'];
const REPLIES = ['Booked 10am at the campus courts.', 'Found three gift ideas, sending links.', 'Reminder set for 9pm.', 'Out for delivery, arriving by 6.'];
const TOOLS = ['memory', 'google', 'web', 'browser', 'notion', 'tasks', 'goals', 'reply'];
let state: Snapshot | null = null;
let seq = 0;

export function demoSnapshot(): Snapshot {
  const now = Date.now() / 1000;
  if (!state) {
    state = { at: now, live: true, jobs: [], workflows: [], events: [], messages: [],
      goals: OUTCOMES.map((outcome, i) => ({ id: 'g' + i, outcome, state: i > 7 ? 'completed' : 'open',
        created: now - 9000 + i * 600, updated: now - 4000 + i * 300, sources: 1 + (i * 7) % 5, actions: { completed: i % 3, running: i % 2 }, live: false })) };
    state.messages = [0, 1, 2].map(i => ({ id: 'm' + seq++, dir: 'in' as const, at: now - 300 + i * 60, text: TEXTS[i], goal: 'g' + i, state: 'done' }));
  }
  const s = state;
  s.at = now;
  if (Math.random() < .35) {
    const goal = Math.random() < .7 ? s.goals[Math.floor(Math.random() * 6)] : null;
    s.messages.push({ id: 'm' + seq++, dir: 'in', at: now, text: TEXTS[seq % TEXTS.length], goal: goal?.id ?? null, state: 'running' });
    if (goal) { goal.sources++; goal.live = true; goal.updated = now; }
    s.jobs = [{ id: 'j' + seq, kind: 'chat', state: 'running' }];
    for (let i = 0; i < 5; i++) s.events.push({ id: seq++, at: now - 1 + i * .25, to: i === 0 ? 'model' : TOOLS[Math.floor(Math.random() * 7)], tool: i === 0 ? 'opus' : 'read_memory', op: i === 3 ? 'click' : null, failed: Math.random() < .08, source: 'worker' });
  } else if (Math.random() < .3) {
    s.messages.push({ id: 'm' + seq++, dir: 'out', at: now, text: REPLIES[seq % REPLIES.length], goal: null, state: null });
    s.events.push({ id: seq++, at: now, to: 'reply', failed: false, source: 'worker' });
    s.jobs = []; s.goals.forEach(g => { g.live = false; });
  } else if (Math.random() < .2) {
    s.workflows = [{ id: 'w' + seq++, workflow: 'gmail-triage', state: 'running' }];
    s.events.push({ id: seq++, at: now, to: 'model', failed: false, source: 'workflow' }, { id: seq++, at: now + .4, to: 'google', failed: false, source: 'workflow' });
  } else s.workflows = [];
  s.live = s.jobs.length > 0 || s.workflows.length > 0;
  s.messages = s.messages.slice(-40); s.events = s.events.filter(e => now - e.at < 180);
  return JSON.parse(JSON.stringify(s));
}

export function demoGoal(id: string): GoalDetail {
  const g = state!.goals.find(x => x.id === id)!;
  return { id, outcome: g.outcome, state: g.state, created: g.created, updated: g.updated,
    actions: [{ kind: 'reminder', state: 'running', due: g.updated + 7200, label: 'Text a reminder before it closes' },
      { kind: 'review', state: 'completed', due: null, label: 'Check whether it was confirmed' }],
    messages: state!.messages.filter(m => m.goal === id), jobs: [{ id: 'j1', kind: 'chat', state: 'done', created: g.created }] };
}
