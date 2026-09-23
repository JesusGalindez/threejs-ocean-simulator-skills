// Mide coste de rehorneado y salto por paso de deriva de nubes.
import { chromium } from 'playwright-core';
import http from 'http';
import fs from 'fs';
const html = fs.readFileSync('/tmp/oceano-prueba.html', 'utf8');
const server = http.createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(html);
});
await new Promise(r => server.listen(8927, r));
const errores = [];
const browser = await chromium.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
const page = await browser.newPage({ viewport: { width: 640, height: 400 } });
page.on('pageerror', e => errores.push('pageerror: ' + e.message));
page.on('console', m => { if (m.type() === 'error' && !m.text().includes('favicon')) errores.push('console.error: ' + m.text()); });
await page.goto('http://127.0.0.1:8927/');
await page.waitForTimeout(14000);
console.log('ARRANQUE:', errores.splice(0).join(' || ') || 'sin errores');
await page.evaluate(() => window.__apply({ preajuste: 'Temporal' }));
await page.waitForTimeout(4000);
console.log('COSTE rehorneado (Temporal, cielo 1024):', await page.evaluate(() => window.__costeCielo(10)));
console.log('PASO vel=3:', JSON.stringify(await page.evaluate(() => window.__pasoNube(3))));
console.log('PASO vel=6 (máx deslizador):', JSON.stringify(await page.evaluate(() => window.__pasoNube(6))));
await page.evaluate(() => window.__apply({ preajuste: 'Calma glaseada', nubesVelocidad: 6 }));
await page.waitForTimeout(3000);
console.log('PASO calma+cirros vel=6:', JSON.stringify(await page.evaluate(() => window.__pasoNube(6))));
// Intento de alto fps: mínimo océano + viewport pequeño, nubes puestas
await page.evaluate(() => window.__rebuild({ resolucion: 64, cascadas: 1 }));
await page.setViewportSize({ width: 320, height: 200 });
await page.waitForTimeout(6000);
console.log('FPS modo ligero:', JSON.stringify(await page.evaluate(() => window.__info())));
await page.screenshot({ path: '/tmp/nubes-ligero1.png' });
await page.waitForTimeout(700);
await page.screenshot({ path: '/tmp/nubes-ligero2.png' });
console.log('errores:', errores.length ? errores.join(' || ') : 'sin errores');
await browser.close();
server.close();
