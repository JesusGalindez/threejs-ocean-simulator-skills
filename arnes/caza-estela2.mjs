// Persecución del barco para ver la estela de cerca.
import { chromium } from 'playwright-core';
import http from 'http';
import fs from 'fs';
const html = fs.readFileSync('/tmp/oceano-prueba.html', 'utf8');
const server = http.createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(html);
});
await new Promise(r => server.listen(8924, r));
const errores = [];
const browser = await chromium.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
const page = await browser.newPage({ viewport: { width: 800, height: 500 } });
page.on('pageerror', e => errores.push('pageerror: ' + e.message));
page.on('console', m => { if (m.type() === 'error' && !m.text().includes('favicon')) errores.push('console.error: ' + m.text()); });
await page.goto('http://127.0.0.1:8924/');
await page.waitForTimeout(14000);
await page.evaluate(() => window.__apply({ preajuste: 'Calma glaseada', velBarco: 8, intensidadEstela: 1.5 }));
await page.waitForTimeout(5000);
const f1 = await page.evaluate(() => window.__flota());
await page.waitForTimeout(1200);
const f2 = await page.evaluate(() => window.__flota());
const dx = f2.barco[0] - f1.barco[0], dz = f2.barco[2] - f1.barco[2];
const n = Math.hypot(dx, dz), ux = dx / n, uz = dz / n;
console.log('rumbo:', [ux.toFixed(2), uz.toFixed(2)], 'pos:', f2.barco.map(v => +v.toFixed(1)));
await page.evaluate(([bx, by, bz, ux, uz]) => window.__apply({
  camara: [bx - ux * 38, by + 15, bz - uz * 38], objetivo: [bx + ux * 25, 0, bz + uz * 25]
}), [f2.barco[0], f2.barco[1], f2.barco[2], ux, uz]);
await page.waitForTimeout(2500);
await page.keyboard.press('h');
await page.waitForTimeout(400);
await page.screenshot({ path: '/tmp/final-estela.png' });
console.log('errores:', errores.length ? errores.join(' || ') : 'sin errores');
await browser.close();
server.close();
