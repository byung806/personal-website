/** The projects on the homepage, in reading order. Each one has a painting (public/paint/<id>.webp) and a droplet. */
export type ShowcaseItem = {
  id: string;
  /** Tint of the page while this droplet is hovered. */
  color: string;
  /** Droplet centre and radius. Desktop: x of width, y of height, r of min(width, 1.6 x height). Phone: all of width. */
  desktop: [x: number, y: number, r: number];
  phone: [x: number, y: number, r: number];
  /** What floats in front of the painting on the project page. */
  media:
    | { kind: 'image'; src: string; width: string; ratio: number; print?: boolean }
    | { kind: 'video'; src: string; width: string; ratio: number }
    | { kind: 'chat' };
};

const media = '/paint/media';

export const showcase: ShowcaseItem[] = [
  { id: 'stripe', color: '#5a3fd0', desktop: [0.145, 0.375, 0.115], phone: [0.3, 0.55, 0.23],
    media: { kind: 'image', src: '/p/stripe/card.png', width: 'min(46vw, 34svh)', ratio: 1 } },
  { id: 'minion', color: '#f2b61c', desktop: [0.352, 0.275, 0.093], phone: [0.77, 0.47, 0.17],
    media: { kind: 'chat' } },
  { id: 'runway', color: '#5b2d86', desktop: [0.572, 0.35, 0.12], phone: [0.71, 0.97, 0.22],
    media: { kind: 'image', src: `${media}/runway.webp`, width: 'min(88vw, 70svh)', ratio: 1 } },
  { id: 'reels', color: '#a85a3a', desktop: [0.815, 0.29, 0.106], phone: [0.26, 1.15, 0.2],
    media: { kind: 'video', src: '/p/reels/zipper', width: 'min(56vw, 35svh)', ratio: 9 / 16 } },
  { id: 'echo', color: '#2a2430', desktop: [0.3, 0.665, 0.11], phone: [0.73, 1.55, 0.21],
    media: { kind: 'video', src: `${media}/echo`, width: 'min(86vw, 92svh)', ratio: 1.55 } },
  { id: 'first-light', color: '#3b3278', desktop: [0.503, 0.765, 0.088], phone: [0.28, 1.68, 0.19],
    media: { kind: 'video', src: `${media}/first-light`, width: 'min(82vw, 72svh)', ratio: 1.25 } },
  { id: 'eeg-classification', color: '#33788c', desktop: [0.702, 0.67, 0.104], phone: [0.73, 2.1, 0.2],
    media: { kind: 'image', src: '/p/eeg-classification/umd_eeg_tsne.png', width: 'min(80vw, 68svh)', ratio: 853 / 701, print: true } },
  { id: '3d-renderer', color: '#1d5fc0', desktop: [0.9, 0.7, 0.088], phone: [0.27, 2.19, 0.2],
    media: { kind: 'video', src: `${media}/3d-renderer`, width: 'min(72vw, 56svh)', ratio: 1 } },
  { id: 'troopwebhost', color: '#5f8f34', desktop: [0.105, 0.785, 0.084], phone: [0.52, 2.68, 0.2],
    media: { kind: 'image', src: `${media}/troopwebhost.webp`, width: 'min(96vw, 96svh)', ratio: 3944 / 2564 } },
];

export const painting = (id: string) => `/paint/${id}.webp`;
export const dropImage = (id: string) => `/paint/drops/${id}.webp`;
