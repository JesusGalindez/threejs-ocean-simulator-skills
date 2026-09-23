// Barrido artístico final: Calma / Brisa / Temporal con defaults.
import { chromium } from 'playwright-core';
import http from 'http';
import fs from 'fs';
const html = fs.readFileSync('/tmp/oceano-prueba.html', 'utf8');
const server = http.createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(html);
});
await new Promise(r => server.listen(8929, r));
const errores = [];
const browser = await chromium.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
const page = await browser.newPage({ viewport: { width: 800, height: 500 } });
page.on('pageerror', e => errores.push('pageerror: ' + e.message));
page.on('console', m => { if (m.type() === 'error' && !m.text().includes('favicon')) errores.push('console.error: ' + m.text()); });
await page.goto('http://127.0.0.1:8929/');
await page.waitForTimeout(14000);
for (const [p, f] of [['Calma glaseada', 'rev-calma'], ['Brisa de tarde', 'rev-brisa'], ['Temporal', 'rev-temporal']]) {
  await page.evaluate(pp => window.__apply({ preajuste: pp, camara: [0, 12, 70], objetivo: [0, 2, -20] }), p);
  await page.waitForTimeout(5000);
  await page.keyboard.press('h');
  await page.waitForTimeout(300);
  await page.screenshot({ path: `/tmp/${f}.png` });
  await page.keyboard.press('h');
  console.log(p, await page.evaluate(() => window.__hs()), '|', await page.evaluate(() => window.__info()).then(i => i.fps));
}
console.log('errores:', errores.length ? errores.join(' || ') : 'sin errores');
await browser.close();
server.close();
