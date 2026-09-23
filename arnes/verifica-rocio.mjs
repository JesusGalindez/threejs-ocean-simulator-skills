// Verificación ligera §5.3 en SwiftShader: arranque + spray off/on + presets.
// Viewport pequeño y esperas cortas para no saturar el rasterizador por software.
import { chromium } from 'playwright-core';
import http from 'http';
import fs from 'fs';
const html = fs.readFileSync('/tmp/oceano-prueba.html', 'utf8');
const server = http.createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(html);
});
await new Promise(r => server.listen(8908, r));
const errores = [];
const browser = await chromium.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
const page = await browser.newPage({ viewport: { width: 640, height: 400 } });
page.on('pageerror', e => errores.push('pageerror: ' + e.message));
page.on('console', m => { if (m.type() === 'error' && !m.text().includes('favicon')) errores.push('console.error: ' + m.text()); });
const err0 = () => errores.splice(0).join(' || ') || 'sin errores';
await page.goto('http://127.0.0.1:8908/');
await page.waitForTimeout(15000);
console.log('1. ARRANQUE:', err0());
console.log('   info:', JSON.stringify(await page.evaluate(() => window.__info())));
await page.evaluate(() => window.__apply({ preajuste: 'Temporal', camara: [0, 10, 46], objetivo: [0, 3, -30] }));
await page.waitForTimeout(8000);
console.log('2. TEMPORAL+rocio:', await page.evaluate(() => window.__hs()), '|', err0());
await page.screenshot({ path: '/tmp/rocio-on.png' });
await page.evaluate(() => window.__apply({ rocio: 0 }));
await page.waitForTimeout(3000);
await page.screenshot({ path: '/tmp/rocio-off.png' });
console.log('3. ROCIO off/on capturado:', err0());
// presets en cadena (rápido, verifica que el default rocio=0 no rompe)
for (const p of ['Calma glaseada', 'Brisa de tarde', 'Mar picado', 'Temporal', 'Atardecer', 'Caribe']) {
  await page.evaluate(pp => window.__apply({ preajuste: pp }), p);
  await page.waitForTimeout(2500);
}
console.log('4. PREAJUSTES x6:', err0());
// reconstrucción mínima
await page.evaluate(() => window.__rebuild({ resolucion: 128, cascadas: 1 }));
await page.waitForTimeout(3000);
console.log('5. REBUILD 128x1:', err0());
await page.evaluate(() => window.__rebuild({ resolucion: 256, cascadas: 3 }));
await page.waitForTimeout(3000);
console.log('6. REBUILD 256x3:', err0());
await browser.close();
server.close();
