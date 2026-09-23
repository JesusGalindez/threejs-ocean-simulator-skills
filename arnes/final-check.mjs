// Chequeo final: A/B labio + A/B rocío en primer plano + batería corta.
import { chromium } from 'playwright-core';
import http from 'http';
import fs from 'fs';
const html = fs.readFileSync('/tmp/oceano-prueba.html', 'utf8');
const server = http.createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(html);
});
await new Promise(r => server.listen(8921, r));
const errores = [];
const browser = await chromium.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
const page = await browser.newPage({ viewport: { width: 640, height: 400 } });
page.on('pageerror', e => errores.push('pageerror: ' + e.message));
page.on('console', m => { if (m.type() === 'error' && !m.text().includes('favicon')) errores.push('console.error: ' + m.text()); });
const err0 = () => errores.splice(0).join(' || ') || 'sin errores';
await page.goto('http://127.0.0.1:8921/');
await page.waitForTimeout(14000);
console.log('ARRANQUE:', err0(), JSON.stringify(await page.evaluate(() => window.__info())));
await page.evaluate(() => window.__apply({ preajuste: 'Temporal', camara: [0, 4.5, 20], objetivo: [0, 2.5, -14] }));
await page.waitForTimeout(6000);
await page.keyboard.press('h');
await page.waitForTimeout(500);
// A/B labio (rocío off para aislar)
await page.evaluate(() => window.__apply({ rocio: 0, ruptura: 0 }));
await page.waitForTimeout(2500);
await page.screenshot({ path: '/tmp/final-labio-off.png' });
await page.evaluate(() => window.__apply({ ruptura: 1.5 }));
await page.waitForTimeout(2500);
await page.screenshot({ path: '/tmp/final-labio-fuerte.png' });
console.log('LABIO A/B:', err0());
// A/B rocío (labio preset)
await page.evaluate(() => window.__apply({ ruptura: 0.5, rocio: 0 }));
await page.waitForTimeout(2500);
await page.screenshot({ path: '/tmp/final-rocio-off.png' });
await page.evaluate(() => window.__apply({ rocio: 1 }));
await page.waitForTimeout(2500);
await page.screenshot({ path: '/tmp/final-rocio-on.png' });
console.log('ROCIO A/B:', err0(), await page.evaluate(() => window.__hs()));
// presets + rebuild
for (const p of ['Calma glaseada', 'Brisa de tarde', 'Mar picado', 'Temporal', 'Atardecer', 'Caribe']) {
  await page.evaluate(pp => window.__apply({ preajuste: pp }), p);
  await page.waitForTimeout(2000);
}
console.log('PRESETS:', err0());
await page.evaluate(() => window.__rebuild({ resolucion: 128, cascadas: 1 }));
await page.waitForTimeout(2500);
await page.evaluate(() => window.__rebuild({ resolucion: 256, cascadas: 3 }));
await page.waitForTimeout(2500);
console.log('REBUILD:', err0());
await browser.close();
server.close();
