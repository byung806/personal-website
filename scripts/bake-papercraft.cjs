// Bakes the paper town's prints (public/play/papercraft/baked/): every keyed piece is printed once in a browser and
// packed into WebP atlases, so the live page loads images instead of printing ~200 cards on the main thread.
// Run after changing any art in public/play/papercraft/scene.js:
//   1. serve public/ on a port (e.g. `npx serve public -l 8765` or `python3 -m http.server 8765 -d public`)
//   2. node scripts/bake-papercraft.cjs [http://localhost:8765]
// Needs Playwright (`npm i -g playwright` or PW=/path/to/playwright).
const fs = require('fs'), path = require('path');
const { chromium } = require(process.env.PW || 'playwright');
(async () => {
  const base = process.argv[2] || 'http://localhost:8765';
  const out = path.join(__dirname, '..', 'public', 'play', 'papercraft', 'baked');
  const b = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--enable-gpu', '--ignore-gpu-blocklist'] });   // CHROME=path: a browser of your own
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  p.on('pageerror', (e) => console.error('page error:', e.message));
  await p.goto(`${base}/play/papercraft/index.html?bake&res=1.25`);
  await p.waitForFunction(() => window.__bake, null, { timeout: 180000 });
  const { manifest, atlases } = await p.evaluate(() => window.__bake);
  fs.mkdirSync(out, { recursive: true });
  for (const f of fs.readdirSync(out)) fs.unlinkSync(path.join(out, f));
  atlases.forEach((url, i) => fs.writeFileSync(path.join(out, manifest.atlases[i]), Buffer.from(url.split(',')[1], 'base64')));
  fs.writeFileSync(path.join(out, 'manifest.json'), JSON.stringify(manifest));
  const kb = fs.readdirSync(out).reduce((n, f) => n + fs.statSync(path.join(out, f)).size, 0) / 1024;
  console.log(`baked ${Object.keys(manifest.prints).length} prints into ${atlases.length} atlas(es), ${Math.round(kb)} KB`);
  await b.close();
})();
