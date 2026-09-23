// Batería §5.3: arranque, reconstrucción, extremos, Hs vs viento, swell, tecla H, presets.
// Sirve /tmp/oceano-prueba.html en Chrome (SwiftShader). Lento pero determinista.
import { chromium } from 'playwright-core';
import http from 'http';
import fs from 'fs';

const html = fs.readFileSync('/tmp/oceano-prueba.html', 'utf8');
const server = http.createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(html);
});
await new Promise(r => server.listen(8904, r));

const browser = await chromium.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
const page = await browser.newPage({ viewport: { width: 800, height: 500 } });
const errores = [];
page.on('pageerror', e => errores.push('pageerror: ' + e.message));
page.on('console', m => { if (m.type() === 'error' && !m.text().includes('favicon')) errores.push('console.error: ' + m.text()); });
const err0 = () => errores.splice(0).join(' || ') || 'sin errores';

await page.goto('http://127.0.0.1:8904/');
await page.waitForTimeout(12000);
console.log('1. ARRANQUE:', err0());
console.log('   info:', JSON.stringify(await page.evaluate(() => window.__info())));

// Hs directo: espera a que estimateHs corra tras cada cambio (hsDirty->limpio)
async function hsTras(seg = 12) {
  await page.waitForTimeout(seg * 1000);
  return await page.evaluate(() => window.__hs());
}

// 2. Reconstrucción
for (const r of [64, 128, 256, 512]) {
  for (const c of [1, 2, 3]) {
    try {
      await page.evaluate(([rr, cc]) => window.__rebuild({ resolucion: rr, cascadas: cc }), [r, c]);
      await page.waitForTimeout(2500);
    } catch (e) { console.log(`2. RECONSTRUCCION ${r}x${c}: EXCEPCION ${e.message}`); }
  }
}
console.log('2. RECONSTRUCCION 64/128/256/512 x 1/2/3:', err0());
await page.evaluate(() => window.__rebuild({ resolucion: 256, cascadas: 3 }));

// 3. Extremos
await page.evaluate(() => window.__apply({ preajuste: 'Brisa de tarde' }));
for (const cfg of [
  { velocidadViento: 1 }, { velocidadViento: 32 }, { choppiness: 0 },
  { profundidad: 3 }, { peso0: 0, peso1: 0, peso2: 0 },
  { parche0: 4000, parche1: 800, parche2: 200 },
  { corteOndaCorta: 0.4, escalaAltura: 3, swellAltura: 8 },
]) {
  try {
    await page.evaluate(c => window.__apply(c), cfg);
    await page.waitForTimeout(2000);
  } catch (e) { console.log('3. EXTREMOS', JSON.stringify(cfg), 'EXCEPCION', e.message); }
}
console.log('3. EXTREMOS:', err0());

// 4. Hs frente a viento (swell 0 para comparar con la tabla §1)
console.log('4. HS vs VIENTO (tabla §1: 8->1.00, 12->2.24, 20->6.17, 30->13.94):');
await page.evaluate(() => window.__apply({ preajuste: 'Brisa de tarde', peso0: 1, peso1: 1, peso2: 1, swellAltura: 0, madurez: 0.84 }));
for (const v of [8, 12, 20, 30]) {
  await page.evaluate(vv => window.__apply({ velocidadViento: vv }), v);
  console.log(`   viento ${v}: Hs =`, await hsTras());
}
console.log('   errores:', err0());

// 5. Swell: pedir 3.2, medir 3.21 ± 0.05
await page.evaluate(() => window.__apply({ velocidadViento: 3.5, swellAltura: 3.2 }));
console.log('5. SWELL 3.2 + viento 3.5: Hs =', await hsTras(), '(§1: 3.21 con swell / 0.21 sin swell)');
await page.evaluate(() => window.__apply({ swellAltura: 0 }));
console.log('   solo viento 3.5: Hs =', await hsTras());
console.log('   errores:', err0());

// 6. Tecla H
const vis0 = await page.evaluate(() => getComputedStyle(document.querySelector('.lil-gui.root')).display);
await page.keyboard.press('h');
await page.waitForTimeout(500);
const vis1 = await page.evaluate(() => getComputedStyle(document.querySelector('.lil-gui.root')).display);
await page.keyboard.press('h');
await page.waitForTimeout(500);
const vis2 = await page.evaluate(() => getComputedStyle(document.querySelector('.lil-gui.root')).display);
console.log(`6. TECLA H: antes=${vis0} tras H=${vis1} tras Hx2=${vis2}`, vis0 !== vis1 && vis0 === vis2 ? 'OK' : 'FALLO');

// 7. Preajustes en cadena
for (const p of ['Calma glaseada', 'Brisa de tarde', 'Mar picado', 'Temporal', 'Atardecer', 'Caribe']) {
  await page.evaluate(pp => window.__apply({ preajuste: pp }), p);
  await page.waitForTimeout(2500);
}
console.log('7. PREAJUSTES x6:', err0());
await page.screenshot({ path: '/tmp/prueba-caribe.png' });

await browser.close();
server.close();
