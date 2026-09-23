// Batería §4.6: presets, rebuilds y extremos con flotadores/estela.
import { chromium } from 'playwright-core';
import http from 'http';
import fs from 'fs';
const html = fs.readFileSync('/tmp/oceano-prueba.html', 'utf8');
const server = http.createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(html);
});
await new Promise(r => server.listen(8925, r));
const errores = [];
const browser = await chromium.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
const page = await browser.newPage({ viewport: { width: 640, height: 400 } });
page.on('pageerror', e => errores.push('pageerror: ' + e.message));
page.on('console', m => { if (m.type() === 'error' && !m.text().includes('favicon')) errores.push('console.error: ' + m.text()); });
const err0 = () => errores.splice(0).join(' || ') || 'sin errores';
await page.goto('http://127.0.0.1:8925/');
await page.waitForTimeout(14000);
console.log('ARRANQUE:', err0());
for (const p of ['Calma glaseada', 'Brisa de tarde', 'Mar picado', 'Temporal', 'Atardecer', 'Caribe']) {
  await page.evaluate(pp => window.__apply({ preajuste: pp }), p);
  await page.waitForTimeout(2000);
}
console.log('PRESETS x6:', err0());
for (const cfg of [
  { flotadores: false }, { flotadores: true, velBarco: 0, intensidadEstela: 0 },
  { velBarco: 12, intensidadEstela: 1.5 }, { velocidadViento: 1 }, { velocidadViento: 32 },
  { choppiness: 0 }, { profundidad: 3 }, { peso0: 0, peso1: 0, peso2: 0 },
  { flotadores: true, velBarco: 7, intensidadEstela: 0.8, velocidadViento: 12 },
]) {
  await page.evaluate(c => window.__apply(c), cfg);
  await page.waitForTimeout(1800);
}
console.log('EXTREMOS:', err0());
for (const r of [128, 512]) {
  await page.evaluate(rr => window.__rebuild({ resolucion: rr, cascadas: 2 }), r);
  await page.waitForTimeout(2500);
}
console.log('REBUILD:', err0());
await page.evaluate(() => window.__rebuild({ resolucion: 256, cascadas: 3 }));
await page.evaluate(() => window.__apply({ preajuste: 'Temporal', peso0: 1, peso1: 1, peso2: 1 }));
await page.waitForTimeout(4000);
console.log('HS Temporal:', await page.evaluate(() => window.__hs()));
console.log('ALTURA:', JSON.stringify(await page.evaluate(() => window.__altura())));
console.log('final:', err0());
await browser.close();
server.close();
