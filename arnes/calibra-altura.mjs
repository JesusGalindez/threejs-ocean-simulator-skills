// Calibración §4.6: CPU (signos ±1) vs GPU en 5 puntos × 2 instantes.
import { chromium } from 'playwright-core';
import http from 'http';
import fs from 'fs';
const html = fs.readFileSync('/tmp/oceano-prueba.html', 'utf8');
const server = http.createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(html);
});
await new Promise(r => server.listen(8922, r));
const errores = [];
const browser = await chromium.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
const page = await browser.newPage({ viewport: { width: 640, height: 400 } });
page.on('pageerror', e => errores.push('pageerror: ' + e.message));
page.on('console', m => { if (m.type() === 'error' && !m.text().includes('favicon')) errores.push('console.error: ' + m.text()); });
await page.goto('http://127.0.0.1:8922/');
await page.waitForTimeout(14000);
console.log('ARRANQUE:', errores.splice(0).join(' || ') || 'sin errores');
await page.evaluate(() => window.__apply({ preajuste: 'Temporal', velBarco: 0, intensidadEstela: 0, flotadores: false }));
await page.waitForTimeout(6000);
console.log('T1:', JSON.stringify(await page.evaluate(() => window.__altura())));
console.log('FLOTA1:', JSON.stringify(await page.evaluate(() => window.__flota())));
await page.waitForTimeout(3000);
console.log('T2:', JSON.stringify(await page.evaluate(() => window.__altura())));
console.log('errores:', errores.length ? errores.join(' || ') : 'sin errores');
await browser.close();
server.close();
