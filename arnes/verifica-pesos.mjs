// Verifica quirk pesos: a 0, cambio de preajuste, Hs debe volver.
import { chromium } from 'playwright-core';
import http from 'http';
import fs from 'fs';
const html = fs.readFileSync('/tmp/oceano-prueba.html', 'utf8');
const server = http.createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(html);
});
await new Promise(r => server.listen(8926, r));
const errores = [];
const browser = await chromium.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
const page = await browser.newPage({ viewport: { width: 640, height: 400 } });
page.on('pageerror', e => errores.push('pageerror: ' + e.message));
page.on('console', m => { if (m.type() === 'error' && !m.text().includes('favicon')) errores.push('console.error: ' + m.text()); });
await page.goto('http://127.0.0.1:8926/');
await page.waitForTimeout(14000);
await page.evaluate(() => window.__apply({ peso0: 0, peso1: 0, peso2: 0 }));
await page.waitForTimeout(2500);
console.log('pesos 0 -> Hs =', await page.evaluate(() => window.__hs()));
await page.evaluate(() => window.__apply({ preajuste: 'Temporal' }));
await page.waitForTimeout(4000);
console.log('tras Temporal -> Hs =', await page.evaluate(() => window.__hs()), '(esperado 13.21)');
await page.evaluate(() => window.__apply({ preajuste: 'Brisa de tarde' }));
await page.waitForTimeout(4000);
console.log('tras Brisa -> Hs =', await page.evaluate(() => window.__hs()), '(esperado ~2.5)');
console.log('errores:', errores.length ? errores.join(' || ') : 'sin errores');
await browser.close();
server.close();
