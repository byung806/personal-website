/**
 * Puts the clips from public/christmas-2026 (gitignored) into Vercel Blob for /letters/to-adela/christmas.
 * Their addresses get a random ending, so they can't be guessed. Run again to replace what is there.
 *
 *   node --env-file=.env.local scripts/upload-christmas-clips.js
 */
const fs = require('fs');
const path = require('path');
const { put, list, del } = require('@vercel/blob');

const FOLDER = 'christmas-2026';
const dir = path.join(__dirname, '..', 'public', FOLDER);

(async () => {
  const { blobs: old } = await list({ prefix: `${FOLDER}/` });
  const files = [];
  for (const name of fs.readdirSync(dir).filter((n) => /^(\d+-[pl]\.(jpg|mp4)|photo\.jpg|tree\.mp4)$/.test(n)).sort()) {
    const { url } = await put(`${FOLDER}/${name}`, fs.readFileSync(path.join(dir, name)), { access: 'public', addRandomSuffix: true });
    files.push({ name, url });
    console.log(name);
  }
  // What the page reads to find them
  await put(`${FOLDER}/list.json`, JSON.stringify(files), { access: 'public', addRandomSuffix: false, cacheControlMaxAge: 60, contentType: 'application/json' });
  const gone = old.filter((b) => !b.pathname.endsWith('/list.json'));
  if (gone.length) await del(gone.map((b) => b.url));
})();
