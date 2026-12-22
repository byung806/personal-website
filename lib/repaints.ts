import { cutout } from '@/content/showcase';

/** Paintings the visitor has had repainted, by project. Kept until the page is reloaded, which brings the originals back. */
const repaints = new Map<string, HTMLCanvasElement>();

export const repaintOf = (id: string) => repaints.get(id);
export const repainted = () => Array.from(repaints.keys());

/** Keeps what `frame` shows right now, finished or not: the painting it opened with, and the repaint over it. */
export function keepRepaint(id: string, frame: HTMLElement) {
  const copy = Object.assign(document.createElement('canvas'), { width: 1600, height: 1000 });
  const ctx = copy.getContext('2d')!;
  for (const layer of Array.from(frame.children)) ctx.drawImage(layer as HTMLImageElement | HTMLCanvasElement, 0, 0, 1600, 1000);
  repaints.set(id, copy);
}

/** The picture in the droplet of a repainted project, put together the way scripts/bake-drops.cjs does the saved ones. */
export async function repaintedDrop(id: string) {
  const repaint = repaints.get(id);
  if (!repaint) return null;
  const project = new Image();
  project.src = cutout(id);
  try { await project.decode(); } catch { return null; } // the saved one, then
  const drop = Object.assign(document.createElement('canvas'), { width: 768, height: 768 });
  const ctx = drop.getContext('2d')!;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(repaint, 300, 0, 1000, 1000, 0, 0, 768, 768);
  ctx.drawImage(project, 0, 0);
  return drop;
}
