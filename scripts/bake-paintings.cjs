// Paints the saved version (seed 0) of every scene with public/paint/painter.js and writes public/paint/<scene>.webp.
// Usage: CHROME=<path to Chrome> PLAYWRIGHT=<path to playwright> node scripts/bake-paintings.cjs [scene...]
const fs = require('fs'), path = require('path'), http = require('http');
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const dir = path.join(__dirname, '../public/paint');
const scenes = process.argv.length > 2 ? process.argv.slice(2)
  : ['stripe', 'minion', 'troopwebhost', 'eeg-classification', '3d-renderer', 'runway', 'reels', 'first-light', 'echo'];
(async () => {
  const server = http.createServer((q, r) => {
    r.setHeader('content-type', q.url.endsWith('.js') ? 'text/javascript' : 'text/html');
    r.end(q.url.endsWith('painter.js') ? fs.readFileSync(path.join(dir, 'painter.js')) : '<!doctype html>');
  }).listen(0);
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME });
  const queue = [...scenes];
  const work = async () => {
    const page = await browser.newPage();
    await page.goto(`http://127.0.0.1:${server.address().port}/`);
    for (let scene; (scene = queue.shift());) {
      const url = await page.evaluate((scene) => new Promise((resolve, reject) => {
        const off = new OffscreenCanvas(1600, 1000);
        const worker = new Worker('/painter.js');
        worker.onerror = (e) => reject(new Error(e.message));
        worker.onmessage = (e) => {
          if (!e.data.done) return;
          worker.terminate();
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result);
          reader.readAsDataURL(e.data.blob);
        };
        worker.postMessage({ canvas: off, scene, save: true }, [off]);
      }), scene);
      fs.writeFileSync(path.join(dir, `${scene}.webp`), Buffer.from(url.split(',')[1], 'base64'));
      console.log(scene);
    }
  };
  await Promise.all([work(), work(), work()]);
  await browser.close();
  server.close();
})();
