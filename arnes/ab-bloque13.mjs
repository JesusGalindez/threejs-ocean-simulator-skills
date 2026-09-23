// A/B del bloque 1-3: original (respaldo) vs modificado, misma cámara y preajuste.
// Uso: node ab-bloque13.mjs <html-antes> <html-despues>
import { chromium } from 'playwright-core';
import http from 'http';
import fs from 'fs';

const ANCLA = "document.getElementById('boot').remove();";
const GANCHOS = `
window.__errores = [];
addEventListener('error', e => window.__errores.push('error: ' + e.message));
window.__apply = function (cfg) {
  if (cfg.preajuste) applyPreset(cfg.preajuste);
  for (const k of Object.keys(cfg)) { if (k in P) P[k] = cfg[k]; }
  if (cfg.camara) camera.position.set(cfg.camara[0], cfg.camara[1], cfg.camara[2]);
  if (cfg.objetivo) controls.target.set(cfg.objetivo[0], cfg.objetivo[1], cfg.objetivo[2]);
  camera.fov = P.fov; camera.updateProjectionMatrix();
  sim.markDirty(); updateSun(); syncUniforms(); refresh(); return true;
};
window.__hs = () => hsValue;
// Contador propio de fotogramas (§5.4): nunca el lector de la interfaz.
window.__cuenta = 0;
(function tic(){ window.__cuenta++; requestAnimationFrame(tic); })();
`;
function prepara(ruta){
  const s = fs.readFileSync(ruta, 'utf8');
  if (s.split(ANCLA).length - 1 !== 1) throw new Error('ancla no única en ' + ruta);
  return s.replace(ANCLA, GANCHOS + '\n' + ANCLA);
}

const [antes, despues] = process.argv.slice(2);
const paginas = { antes: prepara(antes), despues: prepara(despues) };
const server = http.createServer((q, r) => {
  const cual = q.url.includes('despues') ? 'despues' : 'antes';
  r.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); r.end(paginas[cual]);
});
await new Promise(r => server.listen(8932, r));

const browser = await chromium.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  args: ['--no-sandbox', '--use-angle=metal', '--ignore-gpu-blocklist'],
});

const TOMAS = [
  ['Brisa de tarde', [0, 12, 70],  [0, 2, -20],   'brisa'],
  ['Caribe',         [0, 9, 60],   [0, 3, -40],   'caribe'],
  ['Mar picado',     [0, 30, 120], [0, 0, -900],  'horiz'],
];

for (const cual of ['antes', 'despues']){
  const page = await browser.newPage({ viewport: { width: 640, height: 400 } });
  const err = [];
  page.on('pageerror', e => err.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !m.text().includes('favicon')) err.push('console.error: ' + m.text()); });
  await page.goto('http://127.0.0.1:8932/' + cual);
  await page.waitForTimeout(12000);
  for (const [pre, cam, obj, f] of TOMAS){
    await page.evaluate(([p, c, o]) => window.__apply({ preajuste: p, camara: c, objetivo: o }), [pre, cam, obj]);
    await page.waitForTimeout(7000);
    await page.keyboard.press('h'); await page.waitForTimeout(400);
    await page.screenshot({ path: `/tmp/ab-${f}-${cual}.png` });
    await page.keyboard.press('h');
  }
  // Coste: fotogramas propios en 25 s, preajuste Brisa, sin tocar nada.
  await page.evaluate(() => window.__apply({ preajuste: 'Brisa de tarde', camara: [0, 12, 70], objetivo: [0, 2, -20] }));
  await page.waitForTimeout(4000);
  const c0 = await page.evaluate(() => window.__cuenta);
  await page.waitForTimeout(25000);
  const c1 = await page.evaluate(() => window.__cuenta);
  console.log(`${cual}: fotogramas en 25 s = ${c1 - c0}  (${((c1 - c0) / 25).toFixed(2)} fps)  Hs=${await page.evaluate(() => window.__hs().toFixed(2))}  errores: ${err.length ? err.join(' || ') : 'ninguno'}`);
  await page.close();
}
await browser.close(); server.close();
