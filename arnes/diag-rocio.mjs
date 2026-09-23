// Diagnóstico: rocío con umbral 1.2 (casi todo vivo) vs 0.75 (solo crestas).
import { chromium } from 'playwright-core';
import http from 'http';
import fs from 'fs';
const html = fs.readFileSync('/tmp/oceano-prueba.html', 'utf8');
const server = http.createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(html);
});
await new Promise(r => server.listen(8910, r));
const errores = [];
const browser = await chromium.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
const page = await browser.newPage({ viewport: { width: 640, height: 400 } });
page.on('pageerror', e => errores.push('pageerror: ' + e.message));
page.on('console', m => { if (m.type() === 'error' && !m.text().includes('favicon')) errores.push('console.error: ' + m.text()); });
await page.goto('http://127.0.0.1:8910/');
await page.waitForTimeout(14000);
await page.evaluate(() => window.__apply({ preajuste: 'Temporal', rocio: 1, umbralRocio: 1.2, camara: [0, 4.5, 20], objetivo: [0, 2.5, -14] }));
await page.waitForTimeout(5000);
await page.keyboard.press('h');
await page.waitForTimeout(500);
await page.screenshot({ path: '/tmp/rocio-todo.png' });
await page.evaluate(() => window.__apply({ umbralRocio: 0.75 }));
await page.waitForTimeout(4000);
await page.screenshot({ path: '/tmp/rocio-crestas.png' });
console.log('errores:', errores.length ? errores.join(' || ') : 'sin errores');
await browser.close();
server.close();
