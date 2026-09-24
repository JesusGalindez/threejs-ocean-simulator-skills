// Sonda en GPU real: abre una copia de prueba en Safari (sin safaridriver, que pide
// activar la automatización remota) y recibe por POST capturas del canvas y
// fotogramas contados con un contador propio sobre requestAnimationFrame.
//
// Uso: node safari-sonda.mjs escenas.json [html-original] [prefijo-salida]
//   escenas.json = [{ "nombre": "brisa", "cfg": {...}, "espera": 6, "fps": 10 }, ...]
//   cfg admite lo mismo que __apply (preajuste, camara, objetivo, parámetros de P).
//   antes = código que se evalúa tras aplicar cfg y antes de contar fotogramas;
//   medir = código que se evalúa tras la captura y va al informe.
// Las capturas van a /tmp/sonda-<prefijo>-<nombre>.png y el informe a la consola.
import http from 'http';
import fs from 'fs';
import { execSync, spawnSync } from 'child_process';
import { fileURLToPath } from 'url';

// Carpeta del repo, a partir de la de este script (arnes/).
const DIR = fileURLToPath(new URL('..', import.meta.url)).replace(/\/$/, '');
const escenas = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const ORIG = process.argv[3] || DIR + '/oceano-fft-threejs.html';
const PREFIJO = process.argv[4] || 'x';
const PUERTO = 8931;

// Copia con ganchos a partir del original indicado (genera-prueba lee siempre el
// original del proyecto; aquí se admite otro para poder comparar versiones).
const tmpGen = '/tmp/sonda-gen.mjs';
fs.writeFileSync(tmpGen, fs.readFileSync(DIR + '/arnes/genera-prueba.mjs', 'utf8')
  .replace(/const ORIG = .*;/, `const ORIG = ${JSON.stringify(ORIG)};`));
execSync(`node ${tmpGen} /tmp/sonda-prueba.html`);
let html = fs.readFileSync('/tmp/sonda-prueba.html', 'utf8');

const SONDA = `
/* ===== SONDA (solo en copia de prueba) ===== */
(async function(){
  const escenas = ${JSON.stringify(escenas)};
  const post = (ruta, cuerpo) => fetch(ruta, { method: 'POST', body: cuerpo });
  const tick = () => new Promise(r => requestAnimationFrame(r));
  const espera = s => new Promise(r => setTimeout(r, s * 1000));
  gui.hide(); document.getElementById('hud').hidden = true;
  await espera(4);
  for (const e of escenas){
    try {
      window.__errores.length = 0;
      window.__apply(e.cfg || {});
      if (e.cfg && (e.cfg.resolucion || e.cfg.cascadas)) window.__rebuild({});
      if (e.antes) eval(e.antes);
      await espera(e.espera ?? 6);
      let n = 0; const t0 = performance.now();
      while (performance.now() - t0 < (e.fps ?? 6) * 1000){ await tick(); n++; }
      const fps = n / ((performance.now() - t0) / 1000);
      await tick(); await tick();
      const png = renderer.domElement.toDataURL('image/png');
      await post('/png?n=' + encodeURIComponent(e.nombre), png);
      await post('/log', JSON.stringify({ nombre: e.nombre, fps: +fps.toFixed(1),
        hs: hsValue.toFixed(2), errores: window.__errores.slice(), extra: e.medir ? eval(e.medir) : undefined }));
    } catch (err) { await post('/log', JSON.stringify({ nombre: e.nombre, excepcion: String(err && err.stack || err) })); }
  }
  await post('/fin', '');
})();
`;
const ANCLA = "document.getElementById('boot').remove();";
if (html.split(ANCLA).length !== 2) throw new Error('ancla de la sonda no única');
html = html.replace(ANCLA, ANCLA + SONDA);
// Errores de compilación de shaders: three los manda a console.error.
html = html.replace('<script type="module">', `<script>
const _ce = console.error; console.error = function(){ try{ fetch('/log',{method:'POST',body:JSON.stringify({consola:[...arguments].map(String).join(' ').slice(0,3000)})}); }catch(e){} _ce.apply(console, arguments); };
addEventListener('error', e => fetch('/log',{method:'POST',body:JSON.stringify({pageerror:e.message})}));
</script>
<script type="module">`);

let fin;
const terminado = new Promise(r => fin = r);
const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  if (req.method === 'POST'){
    const trozos = [];
    req.on('data', d => trozos.push(d));
    req.on('end', () => {
      const cuerpo = Buffer.concat(trozos).toString();
      if (url.pathname === '/png'){
        const f = `/tmp/sonda-${PREFIJO}-${url.searchParams.get('n')}.png`;
        fs.writeFileSync(f, Buffer.from(cuerpo.split(',')[1], 'base64'));
      } else if (url.pathname === '/log') console.log(cuerpo);
      else if (url.pathname === '/fin') fin();
      res.end('ok');
    });
    return;
  }
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(html);
});
await new Promise(r => server.listen(PUERTO, '127.0.0.1', r));

const url = `http://127.0.0.1:${PUERTO}/?t=${Date.now()}`;
spawnSync('open', ['-a', 'Safari', url]);
spawnSync('osascript', ['-e', 'delay 1', '-e',
  'tell application "Safari" to set bounds of front window to {0, 0, 1280, 800}']);
const limite = setTimeout(() => { console.log('TIEMPO AGOTADO'); fin(); },
  (20 + escenas.reduce((a, e) => a + (e.espera ?? 6) + (e.fps ?? 6) + 3, 0)) * 1000);
await terminado;
clearTimeout(limite);
// Cierra la pestaña de la sonda para que no siga gastando GPU.
spawnSync('osascript', ['-e', `tell application "Safari" to close (every tab of every window whose URL starts with "http://127.0.0.1:${PUERTO}")`]);
server.close();
