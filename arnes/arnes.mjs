// Arnés de verificación §5 — genera copia de prueba con ganchos, sin tocar el original.
// Uso: node arnes.mjs [preset] — sirve el dir, abre Chrome real, captura errores + HUD + screenshot.
import { chromium } from 'playwright-core';
import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

// Carpeta del repo, a partir de la de este script (arnes/).
const DIR = fileURLToPath(new URL('..', import.meta.url)).replace(/\/$/, '');
const ORIG = path.join(DIR, 'oceano-fft-threejs.html');
const PRESET = process.argv[2] || null;

let html = fs.readFileSync(ORIG, 'utf8');
// Gancho de depuración SOLO en la copia servida, jamás en el archivo final (§7, regla 7).
const HOOK = `<script>
window.__errores = [];
addEventListener('error', e => window.__errores.push('error: ' + e.message));
</script>`;
html = html.replace('</body>', HOOK + '\n</body>');
if (html === fs.readFileSync(ORIG, 'utf8')) { console.error('FALLO: ancla </body> no encontrada'); process.exit(1); }

const server = http.createServer((req, res) => {
  if (req.url === '/' || req.url === '/test.html') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(html);
  } else { res.writeHead(404); res.end(); }
});
await new Promise(r => server.listen(8901, r));

const errores = [];
const browser = await chromium.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  args: ['--use-angle=metal', '--enable-unsafe-swiftshader', '--no-sandbox', '--disable-dev-shm-usage'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
page.on('pageerror', e => errores.push('pageerror: ' + e.message));
page.on('console', m => { if (m.type() === 'error') errores.push('console.error: ' + m.text()); });

await page.goto('http://127.0.0.1:8901/test.html');
await page.waitForTimeout(12000);

const hud = await page.evaluate(() => ({
  fps: document.getElementById('hFps')?.textContent,
  hs: document.getElementById('hHs')?.textContent,
  res: document.getElementById('hRes')?.textContent,
  canvas: !!document.querySelector('canvas'),
}));
const webgl2 = await page.evaluate(() => {
  const c = document.createElement('canvas');
  const gl = c.getContext('webgl2');
  if (!gl) return 'SIN WEBGL2';
  const dbg = gl.getExtension('WEBGL_debug_renderer_info');
  return dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : 'webgl2 sin info';
});
await page.screenshot({ path: '/tmp/oceano-arranque.png' });

console.log(JSON.stringify({ hud, webgl2, errores }, null, 2));
await browser.close();
server.close();
process.exit(errores.length ? 2 : 0);
