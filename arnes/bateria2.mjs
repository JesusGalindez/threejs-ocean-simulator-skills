// Batería §5.3 (2ª parte): Hs vs viento con pesos restaurados + swell. Viewport pequeño.
import { chromium } from 'playwright-core';
import http from 'http';
import fs from 'fs';

const html = fs.readFileSync('/tmp/oceano-prueba.html', 'utf8');
const server = http.createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(html);
});
await new Promise(r => server.listen(8905, r));

const browser = await chromium.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
const page = await browser.newPage({ viewport: { width: 640, height: 400 } });
const errores = [];
page.on('pageerror', e => errores.push('pageerror: ' + e.message));
page.on('console', m => { if (m.type() === 'error' && !m.text().includes('favicon')) errores.push('console.error: ' + m.text()); });

await page.goto('http://127.0.0.1:8905/');
await page.waitForTimeout(10000);

async function hsTras(seg = 6) {
  await page.waitForTimeout(seg * 1000);
  return await page.evaluate(() => window.__hs());
}

console.log('TABLA §1 (modelo): 8->1.00, 12->2.24, 20->6.17, 30->13.94');
await page.evaluate(() => window.__apply({
  preajuste: 'Brisa de tarde', peso0: 1, peso1: 1, peso2: 1, swellAltura: 0,
  escalaAltura: 1, choppiness: 1.3,
}));
for (const v of [8, 12, 20, 30]) {
  await page.evaluate(vv => window.__apply({ velocidadViento: vv }), v);
  console.log(`  viento ${v}: Hs =`, await hsTras());
}
await page.evaluate(() => window.__apply({ velocidadViento: 3.5, swellAltura: 3.2 }));
console.log('SWELL pedido 3.2 + viento 3.5: Hs =', await hsTras(), '(§1 espera 3.21)');
await page.evaluate(() => window.__apply({ swellAltura: 0 }));
console.log('solo viento 3.5: Hs =', await hsTras(), '(§1 espera 0.21)');
console.log('errores:', errores.length ? errores.join(' || ') : 'sin errores');
await browser.close();
server.close();
