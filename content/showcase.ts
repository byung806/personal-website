/** The projects on the homepage, in reading order. Each one has a painting (public/paint/<id>.webp) and a droplet. */
export type ShowcaseItem = {
  id: string;
  /** Tint of the page while this droplet is hovered. */
  color: string;
  /** Droplet centre and radius. Desktop: x of width, y of height, r of min(width, 1.6 x height). Phone: all of width. */
  desktop: [x: number, y: number, r: number];
  phone: [x: number, y: number, r: number];
  /**
   * The project itself, hung over the edge of its painting. `ratio` is width / height, `max` a width in pixels, `share`
   * how much of the droplet's picture it is across (scripts/bake-drops.cjs puts it there), `from` the second a clip
   * starts at, which is the frame its still <src>.jpg shows.
   */
  media: { share: number } & (
    | { kind: 'image'; src: string; ratio: number; max?: number; print?: boolean }
    | { kind: 'video'; src: string; ratio: number; from: number }
    | { kind: 'trip' }
  );
};

const media = '/paint/media';

export const showcase: ShowcaseItem[] = [
  { id: 'stripe', color: '#5a3fd0', desktop: [0.145, 0.375, 0.115], phone: [0.3, 0.55, 0.23],
    media: { share: 0.31, kind: 'image', src: '/p/stripe/card.png', ratio: 1, max: 360 } },
  { id: 'minion', color: '#f2b61c', desktop: [0.352, 0.275, 0.093], phone: [0.77, 0.47, 0.17],
    media: { share: 0.62, kind: 'trip' } },
  { id: 'runway', color: '#5b2d86', desktop: [0.572, 0.35, 0.12], phone: [0.71, 0.97, 0.22],
    media: { share: 0.52, kind: 'image', src: `${media}/runway.webp`, ratio: 1 } },
  { id: 'reels', color: '#a85a3a', desktop: [0.815, 0.29, 0.106], phone: [0.26, 1.15, 0.2],
    media: { share: 0.3, kind: 'video', src: '/p/reels/zipper', ratio: 9 / 16, from: 8.52 } },
  { id: 'echo', color: '#2a2430', desktop: [0.3, 0.665, 0.11], phone: [0.73, 1.55, 0.21],
    media: { share: 0.54, kind: 'video', src: `${media}/echo`, ratio: 1.1, from: 2.02 } },
  { id: 'first-light', color: '#3b3278', desktop: [0.503, 0.765, 0.088], phone: [0.28, 1.68, 0.19],
    media: { share: 0.54, kind: 'video', src: `${media}/first-light`, ratio: 1.25, from: 5.52 } },
  { id: 'eeg-classification', color: '#33788c', desktop: [0.702, 0.67, 0.104], phone: [0.73, 2.1, 0.2],
    media: { share: 0.5, kind: 'image', src: '/p/eeg-classification/umd_eeg_tsne.png', ratio: 853 / 701, print: true } },
  { id: '3d-renderer', color: '#1d5fc0', desktop: [0.9, 0.7, 0.088], phone: [0.27, 2.19, 0.2],
    media: { share: 0.43, kind: 'video', src: `${media}/3d-renderer`, ratio: 1, from: 2.02 } },
  { id: 'troopwebhost', color: '#5f8f34', desktop: [0.105, 0.785, 0.084], phone: [0.52, 2.68, 0.2],
    media: { share: 0.66, kind: 'image', src: `${media}/troopwebhost.webp`, ratio: 3944 / 2564 } },
];

export const painting = (id: string) => `/paint/${id}.webp`;
export const dropImage = (id: string) => `/paint/drops/${id}.webp`;
/** What is in the droplet without the painting behind it. */
export const cutout = (id: string) => `/paint/cutouts/${id}.webp`;
