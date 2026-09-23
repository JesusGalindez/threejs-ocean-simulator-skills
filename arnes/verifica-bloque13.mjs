// Verificación del bloque 1-3 en GPU real (Chrome headed, ANGLE/Metal).
import { chromium } from 'playwright-core';
import http from 'http';
import fs from 'fs';
const html = fs.readFileSync('/tmp/oceano-prueba.html', 'utf8');
const server = http.createServer((q, r) => { r.writeHead(200, {'Content-Type':'text/html; charset=utf-8'}); r.end(html); });
await new Promise(r => server.listen(8931, r));
const errores = [];
const browser = await chromium.launch({
  headless: false,
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  args: ['--no-sandbox', '--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu-rasterization'],
});
const page = await browser.newPage({ viewport: { width: 1000, height: 620 } });
page.on('pageerror', e => errores.push('pageerror: ' + e.message));
page.on('console', m => { if (m.type() === 'error' && !m.text().includes('favicon')) errores.push('console.error: ' + m.text()); });
await page.goto('http://127.0.0.1:8931/');
await page.waitForTimeout(9000);

console.log('GPU:', JSON.stringify(await page.evaluate(() => {
  const c = document.createElement('canvas'); const g = c.getContext('webgl2');
  const d = g.getExtension('WEBGL_debug_renderer_info');
  return d ? g.getParameter(d.UNMASKED_RENDERER_WEBGL) : 'desconocido';
})));
console.log('1. ARRANQUE:', errores.length ? errores.join(' || ') : 'sin errores');
console.log('   info:', JSON.stringify(await page.evaluate(() => window.__info())));

// Capturas: horizonte (donde estaba el aliasing) y mediodía (donde estaba el lavado)
const tomas = [
  ['Brisa de tarde', [0, 12, 70], [0, 2, -20], 'b13-brisa'],
  ['Caribe',         [0, 9, 60],  [0, 3, -40], 'b13-caribe'],
  ['Mar picado',     [0, 30, 120],[0, 0, -900],'b13-horizonte'],
  ['Temporal',       [0, 14, 70], [0, 2, -20], 'b13-temporal'],
];
for (const [pre, cam, obj, f] of tomas){
  await page.evaluate(([p, c, o]) => window.__apply({ preajuste: p, camara: c, objetivo: o }), [pre, cam, obj]);
  await page.waitForTimeout(5000);
  await page.keyboard.press('h'); await page.waitForTimeout(250);
  await page.screenshot({ path: `/tmp/${f}.png` });
  await page.keyboard.press('h');
  const info = await page.evaluate(() => window.__info());
  console.log(`   ${pre}: Hs=${await page.evaluate(() => window.__hs())} fps=${info.fps}`);
}

// Reconstrucción: el nivel máximo de mipmap depende de la resolución FFT
for (const r of [64, 128, 256, 512]){
  await page.evaluate(rr => window.__rebuild({ resolucion: rr }), r);
  await page.waitForTimeout(2500);
}
await page.evaluate(() => window.__rebuild({ resolucion: 256, cascadas: 3 }));
await page.waitForTimeout(2000);
console.log('2. RECONSTRUCCION 64/128/256/512:', errores.length ? errores.join(' || ') : 'sin errores');

// Resolución del cielo: se toca por la interfaz, que es quien llama a makeSkyRT
// (el módulo no expone nada al ámbito global, ni debe).
const selCielo = page.locator('.controller:has(.name:text-is("resolución del cielo")) select');
for (const rc of ['512', '2048', '1024']){
  await selCielo.selectOption(rc);
  await page.waitForTimeout(2500);
}
console.log('3. RESOLUCION CIELO 512/2048/1024:', errores.length ? errores.join(' || ') : 'sin errores');

await browser.close(); server.close();
