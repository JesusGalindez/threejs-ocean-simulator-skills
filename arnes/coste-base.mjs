// Coste base §5.4: contador propio sobre rAF (nunca el HUD), viewport pequeño,
// escenas Brisa (defecto) y Caribe (sol alto). 20 s por escena.
import { chromium } from 'playwright-core';
import http from 'http';
import fs from 'fs';

const html = fs.readFileSync('/tmp/oceano-prueba.html', 'utf8');
const server = http.createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(html);
});
await new Promise(r => server.listen(8906, r));
const browser = await chromium.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
const page = await browser.newPage({ viewport: { width: 640, height: 400 } });
await page.goto('http://127.0.0.1:8906/');
await page.waitForTimeout(8000);

async function mide(nombre, cfg, seg = 20) {
  await page.evaluate(c => window.__apply(c), cfg);
  await page.waitForTimeout(3000);
  const r = await page.evaluate((s) => new Promise(res => {
    let n = 0; const t0 = performance.now();
    function f() { n++; if (performance.now() - t0 < s * 1000) requestAnimationFrame(f); else res({ frames: n, ms: performance.now() - t0 }); }
    requestAnimationFrame(f);
  }), seg);
  console.log(`${nombre}: ${r.frames} frames en ${(r.ms / 1000).toFixed(1)} s = ${(r.frames / (r.ms / 1000)).toFixed(2)} fps`);
}

await mide('BASE Brisa ', { preajuste: 'Brisa de tarde' });
await mide('BASE Caribe', { preajuste: 'Caribe' });
await mide('BASE sin bloom', { preajuste: 'Brisa de tarde', bloom: 0 });
await mide('BASE nubes 0', { preajuste: 'Brisa de tarde', bloom: 0.55, nubesCobertura: 0, nubesCirros: 0 });
await browser.close();
server.close();
