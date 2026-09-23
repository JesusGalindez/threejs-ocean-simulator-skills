// Observación visual de nubes a 60fps: GUI oculta, cámara al cielo.
import { chromium } from 'playwright-core';
import http from 'http';
import fs from 'fs';
const html = fs.readFileSync('/tmp/oceano-prueba.html', 'utf8');
const server = http.createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(html);
});
await new Promise(r => server.listen(8928, r));
const errores = [];
const browser = await chromium.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
const page = await browser.newPage({ viewport: { width: 480, height: 300 } });
page.on('pageerror', e => errores.push('pageerror: ' + e.message));
page.on('console', m => { if (m.type() === 'error' && !m.text().includes('favicon')) errores.push('console.error: ' + m.text()); });
await page.goto('http://127.0.0.1:8928/');
await page.waitForTimeout(14000);
await page.evaluate(() => window.__rebuild({ resolucion: 64, cascadas: 1 }));
await page.evaluate(() => window.__apply({ preajuste: 'Temporal', nubesVelocidad: 6, camara: [0, 10, 40], objetivo: [0, 60, -100] }));
await page.waitForTimeout(5000);
await page.keyboard.press('h');
await page.waitForTimeout(300);
console.log('FPS:', JSON.stringify(await page.evaluate(() => window.__info())));
for (let i = 1; i <= 3; i++) {
  await page.screenshot({ path: `/tmp/nubes-cielo${i}.png` });
  await page.waitForTimeout(350);
}
console.log('errores:', errores.length ? errores.join(' || ') : 'sin errores');
await browser.close();
server.close();
