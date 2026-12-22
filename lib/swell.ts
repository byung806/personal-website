import { painting } from '@/content/showcase';

/**
 * Carries a painting across a navigation: it fades in over the page, stays up while the next route loads, and is
 * removed once that route's own full-screen painting is on screen underneath it.
 */
let sheet: HTMLElement | null = null;
let lastOpened: string | null = null;

export function swell(id: string, delay = 0) {
  sheet?.remove();
  const el = document.createElement('div');
  el.style.cssText = 'position:fixed;inset:0;z-index:50;opacity:0;pointer-events:none';
  const img = new Image();
  img.src = painting(id);
  img.style.cssText = 'width:100%;height:100%;object-fit:cover';
  el.append(img);
  document.body.append(el);
  sheet = el;
  lastOpened = id;
  setTimeout(() => sheet === el && landed(), 8000); // the next page never came
  return el.animate({ opacity: [0, 1] }, { duration: 260, delay, fill: 'forwards', easing: 'ease-out' }).finished;
}

export function landed() {
  sheet?.remove();
  sheet = null;
}

/** The project opened from the homepage, once: going back shrinks it into its droplet. */
export function takeLastOpened() {
  const id = lastOpened;
  lastOpened = null;
  return id;
}

export function rememberOpened(id: string) {
  lastOpened = id;
}
