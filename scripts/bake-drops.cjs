// Makes the picture inside each droplet (public/paint/drops/<id>.webp): the middle of the project's painting with the
// project itself on it, `share` wide (content/showcase.ts). It is photographed from the project's own page, so the
// picture that flies out of the droplet is the one that was in it.
// Also saves it without the painting (public/paint/cutouts), for putting on a repainted one (lib/repaints.ts).
// Usage: CHROME=<path to Chrome> PLAYWRIGHT=<path to playwright> node scripts/bake-drops.cjs <site url> [id...]
const fs = require('fs'), path = require('path');
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const [site, ...only] = process.argv.slice(2);
const source = fs.readFileSync(path.join(__dirname, '../content/showcase.ts'), 'utf8');
const items = [...source.matchAll(/id: '([^']+)'[^]*?share: ([\d.]+)/g)].map(([, id, share]) => ({ id, share: +share }));
(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME });
  await Promise.all(items.filter((i) => !only.length || only.includes(i.id)).map(async ({ id, share }) => {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
    await page.addInitScript(() => { window.IntersectionObserver = class { observe() {} disconnect() {} }; }); // nothing starts playing
    await page.goto(`${site}/p/${id}`, { waitUntil: 'load' });
    // Only the project, on nothing, without its shadow
    await page.addStyleTag({ content: `html, body, body * { background-color: transparent !important; } body * { visibility: hidden !important; } .hero > .hero-media * { visibility: visible !important; filter: none !important; } .hero-card::before, .hero-card::after { display: none; } .hero > .hero-media .trip-text { background-color: #fbfbfc !important; } .trip-text:not([data-sent]) { display: none !important; }` });
    await page.evaluate(() => { const v = document.querySelector('.hero > .hero-media video'); if (v) { v.removeAttribute('src'); v.load(); } });
    await page.waitForTimeout(1200);
    const cut = (await page.locator('.hero > .hero-media > *').screenshot({ omitBackground: true })).toString('base64');
    const urls = await page.evaluate(async ({ id, share, cut }) => {
      const load = (src) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
      const make = async (painted) => {
      const S = 1024, canvas = Object.assign(document.createElement('canvas'), { width: S, height: S }), x = canvas.getContext('2d');
      x.imageSmoothingQuality = 'high';
      if (painted) x.drawImage(await load(`/paint/${id}.webp`), 300, 0, 1000, 1000, 0, 0, S, S);
      Object.assign(x, { shadowColor: 'rgba(0,0,0,.5)', shadowBlur: 40, shadowOffsetY: 18 });
      const picture = await load(`data:image/png;base64,${cut}`), w = share * S, h = (w * picture.height) / picture.width;
      x.drawImage(picture, (S - w) / 2, (S - h) / 2, w, h);
      const out = Object.assign(document.createElement('canvas'), { width: 768, height: 768 }), y = out.getContext('2d');
      y.imageSmoothingQuality = 'high';
      y.drawImage(canvas, 0, 0, 768, 768);
      return out.toDataURL('image/webp', 0.82);
      };
      return { drops: await make(true), cutouts: await make(false) };
    }, { id, share, cut });
    for (const [dir, url] of Object.entries(urls)) {
      fs.mkdirSync(path.join(__dirname, `../public/paint/${dir}`), { recursive: true });
      fs.writeFileSync(path.join(__dirname, `../public/paint/${dir}/${id}.webp`), Buffer.from(url.split(',')[1], 'base64'));
    }
    console.log(id);
  }));
  await browser.close();
})();
