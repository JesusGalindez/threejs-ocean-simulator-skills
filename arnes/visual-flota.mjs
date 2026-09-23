// Visual §4.6: barco+estela en Brisa, boya en Temporal + par de movimiento.
import { chromium } from 'playwright-core';
import http from 'http';
import fs from 'fs';
const html = fs.readFileSync('/tmp/oceano-prueba.html', 'utf8');
const server = http.createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(html);
});
await new Promise(r => server.listen(8923, r));
const errores = [];
const browser = await chromium.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
const page = await browser.newPage({ viewport: { width: 800, height: 500 } });
page.on('pageerror', e => errores.push('pageerror: ' + e.message));
page.on('console', m => { if (m.type() === 'error' && !m.text().includes('favicon')) errores.push('console.error: ' + m.text()); });
const err0 = () => errores.splice(0).join(' || ') || 'sin errores';
await page.goto('http://127.0.0.1:8923/');
await page.waitForTimeout(14000);
console.log('ARRANQUE:', err0());
// Barco + estela en Brisa (mar moderado: la estela se lee)
await page.evaluate(() => window.__apply({ preajuste: 'Brisa de tarde', camara: [45, 20, 55], objetivo: [0, 0, -30] }));
await page.waitForTimeout(7000);
await page.keyboard.press('h');
await page.waitForTimeout(400);
await page.screenshot({ path: '/tmp/final-barco.png' });
console.log('BARCO:', err0(), JSON.stringify(await page.evaluate(() => window.__flota())));
// Boya en Temporal + movimiento (dos instantes)
await page.evaluate(() => window.__apply({ preajuste: 'Temporal', camara: [30, 8, 28], objetivo: [20, 2, 5] }));
await page.waitForTimeout(5000);
const b1 = await page.evaluate(() => window.__flota());
await page.screenshot({ path: '/tmp/final-boya.png' });
await page.waitForTimeout(3000);
const b2 = await page.evaluate(() => window.__flota());
console.log('BOYA t1:', JSON.stringify(b1), 't2:', JSON.stringify(b2));
console.log('BOYA Δy:', (b2.boya[1] - b1.boya[1]).toFixed(2), 'm, BARCO Δ:', Math.hypot(b2.barco[0]-b1.barco[0], b2.barco[2]-b1.barco[2]).toFixed(1), 'm');
console.log('errores:', err0());
await browser.close();
server.close();
