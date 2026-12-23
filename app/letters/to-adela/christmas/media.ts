import { existsSync, readdirSync } from 'fs';
import { join } from 'path';
import { list } from '@vercel/blob';

/** One ornament on the tree. Portrait ('p') or landscape ('l'); without `video` it is a photo. */
export type Clip = { shape: 'p' | 'l'; image: string; video?: string };

const FOLDER = 'christmas-2026';

/**
 * The photos and videos are too personal for this public repo. They live in Vercel Blob, named like 03-l.mp4 with a poster
 * 03-l.jpg next to it, plus photo.jpg for the print in the present, and are looked up on each visit. While developing, a gitignored folder in public/ is used instead.
 */
export async function getMedia(): Promise<{ photo?: string; clips: Clip[] }> {
  const local = join(process.cwd(), 'public', FOLDER);
  const files = !process.env.VERCEL && existsSync(local)
    ? readdirSync(local).map((name) => ({ name, url: `/${FOLDER}/${name}` }))
    : await list({ prefix: `${FOLDER}/` }).then((r) => r.blobs.map((b) => ({ name: b.pathname.split('/').pop()!, url: b.url })), () => []);
  let photo: string | undefined;
  const clips = new Map<string, Partial<Clip>>();
  for (const { name, url } of files) {
    if (/^photo.*\.jpg$/.test(name)) photo = url;
    const m = name.match(/^(\d+)-([pl]).*\.(jpg|mp4)$/);
    if (!m) continue;
    clips.set(m[1], { ...clips.get(m[1]), shape: m[2] as 'p' | 'l', [m[3] === 'jpg' ? 'image' : 'video']: url });
  }
  return { photo, clips: Array.from(clips.entries()).sort(([a], [b]) => a.localeCompare(b)).flatMap(([, c]) => (c.image ? [c as Clip] : [])) };
}
