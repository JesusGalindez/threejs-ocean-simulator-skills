// Arnés v2: fuerza GPU real (ignora --disable-gpu de Playwright), captura URL del 404,
// espera hasta 60 s y muestrea HUD + cuenta frames propios.
import { chromium } from 'playwright-core';
import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

// Carpeta del repo, a partir de la de este script (arnes/).
const DIR = fileURLToPath(new URL('..', import.meta.url)).replace(/\/$/, '');
const ORIG = path.join(DIR, 'oceano-fft-threejs.html');

let html = fs.readFileSync(ORIG, 'utf8');
const HOOK = `<script>
window.__errores = [];
addEventListener('error', e => window.__errores.push('error: ' + e.message));
</script>`;
html = html.replace('</body>', HOOK + '\n</body>');

const server = http.createServer((req, res) => {
  if (req.url === '/' || req.url === '/test.html') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(html);
  } else { res.writeHead(404); res.end('nf ' + req.url); }
});
await new Promise(r => server.listen(8901, r));

const errores = [];
const browser = await chromium.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ignoreDefaultArgs: ['--disable-gpu', '--disable-software-rasterizer'],
  args: ['--use-angle=metal', '--enable-unsafe-swiftshader', '--no-sandbox'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
page.on('pageerror', e => errores.push('pageerror: ' + e.message));
page.on('console', m => { if (m.type() === 'error') errores.push('console.error: ' + m.text()); });
page.on('response', r => { if (r.status() >= 400) errores.push(`HTTP ${r.status()}: ${r.url()}`); });

await page.goto('http://127.0.0.1:8901/test.html');
// Muestrea el HUD cada 5 s hasta 60 s
for (let i = 0; i < 12; i++) {
  await page.waitForTimeout(5000);
  const hud = await page.evaluate(() => ({
    fps: document.getElementById('hFps')?.textContent,
    hs: document.getElementById('hHs')?.textContent,
  }));
  console.log(`t=${(i + 1) * 5}s fps=${hud.fps} hs=${hud.hs}`);
  if (hud.fps !== '— fps' && hud.hs !== '—') break;
}
const webgl2 = await page.evaluate(() => {
  const c = document.createElement('canvas');
  const gl = c.getContext('webgl2');
  if (!gl) return 'SIN WEBGL2';
  const dbg = gl.getExtension('WEBGL_debug_renderer_info');
  return dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : 'webgl2 sin info';
});
await page.screenshot({ path: '/tmp/oceano-arranque.png' });
console.log(JSON.stringify({ webgl2, errores }, null, 2));
await browser.close();
server.close();
