// Arnés v3: Chrome headful (ventana visible) para usar la GPU real del Mac.
import { chromium } from 'playwright-core';
import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

// Carpeta del repo, a partir de la de este script (arnes/).
const DIR = fileURLToPath(new URL('..', import.meta.url)).replace(/\/$/, '');
const ORIG = path.join(DIR, 'oceano-fft-threejs.html');
let html = fs.readFileSync(ORIG, 'utf8');

const server = http.createServer((req, res) => {
  if (req.url === '/' || req.url === '/test.html') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(html);
  } else { res.writeHead(404); res.end(); }
});
await new Promise(r => server.listen(8901, r));

const errores = [];
const browser = await chromium.launch({
  headless: false,
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  args: ['--no-sandbox', '--use-angle=metal'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
page.on('pageerror', e => errores.push('pageerror: ' + e.message));
page.on('console', m => { if (m.type() === 'error') errores.push('console.error: ' + m.text()); });
page.on('response', r => { if (r.status() >= 400) errores.push(`HTTP ${r.status()}: ${r.url()}`); });

await page.goto('http://127.0.0.1:8901/test.html');
await page.waitForTimeout(15000);
const info = await page.evaluate(() => {
  const c = document.createElement('canvas');
  const gl = c.getContext('webgl2');
  const dbg = gl.getExtension('WEBGL_debug_renderer_info');
  return {
    renderer: dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : '?',
    fps: document.getElementById('hFps')?.textContent,
    hs: document.getElementById('hHs')?.textContent,
  };
});
await page.screenshot({ path: '/tmp/oceano-gpu.png' });
console.log(JSON.stringify({ info, errores }, null, 2));
await browser.close();
server.close();
