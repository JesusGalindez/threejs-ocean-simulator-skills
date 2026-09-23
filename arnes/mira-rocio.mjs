// Primer plano del rocío: cámara baja cerca de las crestas, on/off.
import { chromium } from 'playwright-core';
import http from 'http';
import fs from 'fs';
const html = fs.readFileSync('/tmp/oceano-prueba.html', 'utf8');
const server = http.createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(html);
});
await new Promise(r => server.listen(8909, r));
const errores = [];
const browser = await chromium.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
const page = await browser.newPage({ viewport: { width: 640, height: 400 } });
page.on('pageerror', e => errores.push('pageerror: ' + e.message));
page.on('console', m => { if (m.type() === 'error' && !m.text().includes('favicon')) errores.push('console.error: ' + m.text()); });
await page.goto('http://127.0.0.1:8909/');
await page.waitForTimeout(14000);
// oculta la GUI para ver el mar (tecla H) y cámara baja
await page.evaluate(() => window.__apply({ preajuste: 'Temporal', rocio: 1, camara: [0, 4.5, 20], objetivo: [0, 2.5, -14] }));
await page.waitForTimeout(6000);
await page.keyboard.press('h');
await page.waitForTimeout(800);
await page.screenshot({ path: '/tmp/rocio-cerca-on.png' });
await page.evaluate(() => window.__apply({ rocio: 0 }));
await page.waitForTimeout(3000);
await page.screenshot({ path: '/tmp/rocio-cerca-off.png' });
console.log('errores:', errores.length ? errores.join(' || ') : 'sin errores');
console.log('info:', JSON.stringify(await page.evaluate(() => window.__info())));
await browser.close();
server.close();
