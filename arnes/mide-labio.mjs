// Mide J en Temporal + captura labio off/on con cámara cercana a cresta.
import { chromium } from 'playwright-core';
import http from 'http';
import fs from 'fs';
const html = fs.readFileSync('/tmp/oceano-prueba.html', 'utf8');
const server = http.createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(html);
});
await new Promise(r => server.listen(8907, r));
const errores = [];
const browser = await chromium.launch({
  headless: false,
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ignoreDefaultArgs: ['--disable-gpu', '--disable-software-rasterizer', '--disable-dev-shm-usage'],
  args: ['--no-sandbox', '--use-angle=metal', '--enable-unsafe-swiftshader'],
});
const page = await browser.newPage({ viewport: { width: 900, height: 550 } });
page.on('pageerror', e => errores.push('pageerror: ' + e.message));
page.on('console', m => { if (m.type() === 'error') errores.push('console.error: ' + m.text()); });
await page.goto('http://127.0.0.1:8907/');
await page.waitForTimeout(14000);
console.log('info:', JSON.stringify(await page.evaluate(() => window.__info())));
await page.evaluate(() => window.__apply({ preajuste: 'Temporal', camara: [0, 9, 42], objetivo: [0, 3, -30] }));
await page.waitForTimeout(6000);
console.log('J-temporal:', JSON.stringify(await page.evaluate(() => window.__jacobiano())));
console.log('HS:', await page.evaluate(() => window.__hs()));
// off
await page.evaluate(() => window.__apply({ ruptura: 0 }));
await page.waitForTimeout(2500);
await page.screenshot({ path: '/tmp/labio4-off.png' });
// on suave (preset) y fuerte
await page.evaluate(() => window.__apply({ ruptura: 0.5 }));
await page.waitForTimeout(2500);
await page.screenshot({ path: '/tmp/labio4-medio.png' });
await page.evaluate(() => window.__apply({ ruptura: 1.5 }));
await page.waitForTimeout(2500);
await page.screenshot({ path: '/tmp/labio4-fuerte.png' });
console.log('errores:', errores.length ? errores.join(' || ') : 'sin errores');
await browser.close();
server.close();
