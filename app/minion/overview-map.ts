import { MessageCircle, Radar, Layers, Bot, Workflow, Sparkles, Brain, Mail, Globe, AppWindow, NotebookPen, ListChecks, Target, Send } from 'lucide-react';

export const W = 1400, H = 860;

export type Box = { x: number; y: number; w: number; h: number; label: string; Icon: typeof Bot };
const big = (x: number, y: number, label: string, Icon: typeof Bot): Box => ({ x, y, w: 156, h: 56, label, Icon });
const tool = (i: number, label: string, Icon: typeof Bot): Box => ({ x: 1080, y: 240 + (i - 3.5) * 54, w: 150, h: 42, label, Icon });

export const NODES: Record<string, Box> = {
  texts: big(110, 150, 'Texts', MessageCircle),
  watchers: big(110, 330, 'Watchers', Radar),
  queue: big(330, 240, 'Queue', Layers),
  worker: big(560, 150, 'Chat worker', Bot),
  workflows: big(560, 330, 'Workflows', Workflow),
  model: big(790, 240, 'Model', Sparkles),
  memory: tool(0, 'Memory', Brain),
  google: tool(1, 'Google', Mail),
  web: tool(2, 'Web', Globe),
  browser: tool(3, 'Browser', AppWindow),
  notion: tool(4, 'Notion', NotebookPen),
  tasks: tool(5, 'Tasks', ListChecks),
  goals: tool(6, 'Goals', Target),
  reply: tool(7, 'Reply', Send),
};
export const TOOLS = ['memory', 'google', 'web', 'browser', 'notion', 'tasks', 'goals', 'reply'];

const right = (n: Box) => [n.x + n.w / 2, n.y] as const;
const left = (n: Box) => [n.x - n.w / 2, n.y] as const;

/** Horizontal S-curve from the right edge of `a` to the left edge of `b`. */
export function link(a: string, b: string) {
  const [x1, y1] = right(NODES[a]), [x2, y2] = left(NODES[b]);
  const dx = (x2 - x1) / 2;
  return `M${x1},${y1} C${x1 + dx},${y1} ${x2 - dx},${y2} ${x2},${y2}`;
}
/** Straight pass through a node body, so bubbles visibly travel through blocks. */
export function through(a: string) {
  const n = NODES[a];
  return `M${n.x - n.w / 2},${n.y} L${n.x + n.w / 2},${n.y}`;
}

export const EDGES: [string, string][] = [
  ['texts', 'queue'], ['watchers', 'queue'], ['queue', 'worker'], ['queue', 'workflows'],
  ['worker', 'model'], ['workflows', 'model'], ...TOOLS.map(t => ['model', t] as [string, string]),
];

// Replies loop back over the top of the map to where texts arrive.
const reply = NODES.reply, texts = NODES.texts;
export const RETURN = `M${reply.x + reply.w / 2},${reply.y} C${reply.x + 150},${reply.y} ${reply.x + 150},16 ${reply.x + 60},16 ` +
  `L${texts.x + 40},16 C${texts.x},16 ${texts.x},${texts.y - 70} ${texts.x},${texts.y - texts.h / 2}`;

export const FIELD = { x: 40, y: 500, w: 1320, h: 330 };
const COLUMNS = 8;
export const MAX_GOALS = COLUMNS * 2;
export const radius = (sources: number) => Math.min(42, 15 + 6 * Math.sqrt(sources));
export function goalSpot(i: number) {
  const col = i % COLUMNS, row = Math.floor(i / COLUMNS);
  return { x: FIELD.x + 95 + col * 161, y: FIELD.y + 95 + row * 150 };
}
/** From the bottom of the model down into a goal orb. */
export function dive(goal: { x: number; y: number }, r: number) {
  const m = NODES.model, sx = m.x, sy = m.y + m.h / 2;
  return `M${sx},${sy} C${sx},${sy + 150} ${goal.x},${goal.y - r - 150} ${goal.x},${goal.y - r}`;
}
