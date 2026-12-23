import { existsSync, readdirSync } from 'fs';
import { join } from 'path';

/** One ornament on the tree. Portrait ('p') or landscape ('l'); without `video` it is a photo. */
export type Clip = { shape: 'p' | 'l'; image: string; video?: string };

const FOLDER = 'christmas-2026';
/** Written by scripts/upload-christmas-clips.js. Reading it takes no key, which the live site doesn't have. */
const LIST = `https://unc3xhh7tqstowag.public.blob.vercel-storage.com/${FOLDER}/list.json`;

/**
 * The photos and videos are too personal for this public repo. They live in Vercel Blob, named like 03-l.mp4 with a poster
 * 03-l.jpg next to it, plus photo.jpg for the print in the present, and are looked up on each visit. While developing, a gitignored folder in public/ is used instead.
 */
export async function getMedia(): Promise<{ photo?: string; film?: string; clips: Clip[] }> {
  const local = join(process.cwd(), 'public', FOLDER);
  const files = !process.env.VERCEL && existsSync(local)
    ? readdirSync(local).map((name) => ({ name, url: `/${FOLDER}/${name}` }))
    : await fetch(LIST, { cache: 'no-store' }).then((r): Promise<{ name: string; url: string }[]> => r.json()).catch(() => []);
  let photo: string | undefined;
  let film: string | undefined; // the finished tree as a video, to keep
  const clips = new Map<string, Partial<Clip>>();
  for (const { name, url } of files) {
    if (/^photo.*\.jpg$/.test(name)) photo = url;
    if (name === 'tree.mp4') film = url;
    const m = name.match(/^(\d+)-([pl]).*\.(jpg|mp4)$/);
    if (!m) continue;
    clips.set(m[1], { ...clips.get(m[1]), shape: m[2] as 'p' | 'l', [m[3] === 'jpg' ? 'image' : 'video']: url });
  }
  return { photo, film, clips: Array.from(clips.entries()).sort(([a], [b]) => a.localeCompare(b)).flatMap(([, c]) => (c.image ? [c as Clip] : [])) };
}
