// Capturas del visor del yate (yate/index.html) en Safari con GPU real.
// Sirve la carpeta del proyecto, abre el visor con ?captura=... y guarda cada vista
// que la página devuelve por POST.
//
// Uso: node arnes/yate-captura.mjs "Perfil,Aérea 3/4" [estudio|mar] [carpeta-salida] [Exterior|Timonera|Camarotes]
import http from 'http';
import fs from 'fs';
import path from 'path';
import { spawnSync } from 'child_process';
import { fileURLToPath } from 'url';

// Carpeta del repo, a partir de la de este script (arnes/).
const DIR = fileURLToPath(new URL('..', import.meta.url)).replace(/\/$/, '');
const VISTAS = process.argv[2] || 'Perfil,Aérea 3/4,Proa baja,Navegando,Popa 3/4';
const FONDO = process.argv[3] || 'estudio';
const SALIDA = process.argv[4] || '/tmp';
const CORTE = process.argv[5] || 'Exterior';
const PUERTO = 8932;
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8' };

let fin;
const terminado = new Promise(r => fin = r);
const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  if (req.method === 'POST') {
    const trozos = [];
    req.on('data', d => trozos.push(d));
    req.on('end', () => {
      const cuerpo = Buffer.concat(trozos).toString();
      if (url.pathname === '/png') {
        const nombre = url.searchParams.get('n').replace(/[^\wÀ-ÿ]+/g, '-');
        const f = path.join(SALIDA, `yate-${FONDO}-${CORTE}-${nombre}.png`);
        fs.writeFileSync(f, Buffer.from(cuerpo.split(',')[1], 'base64'));
        console.log('captura', f);
      } else if (url.pathname === '/log') console.log(cuerpo);
      else if (url.pathname === '/fin') fin();
      res.end('ok');
    });
    return;
  }
  const f = path.join(DIR, decodeURIComponent(url.pathname));
  if (!f.startsWith(DIR) || !fs.existsSync(f)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': TIPOS[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  res.end(fs.readFileSync(f));
});
await new Promise(r => server.listen(PUERTO, '127.0.0.1', r));

const url = `http://127.0.0.1:${PUERTO}/yate/index.html?captura=${encodeURIComponent(VISTAS)}&fondo=${FONDO}&corte=${CORTE}&t=${Date.now()}`;
spawnSync('open', ['-a', 'Safari', url]);
spawnSync('osascript', ['-e', 'delay 1', '-e',
  'tell application "Safari" to set bounds of front window to {0, 0, 1280, 800}']);
const limite = setTimeout(() => { console.log('TIEMPO AGOTADO'); fin(); }, 60000);
await terminado;
clearTimeout(limite);
spawnSync('osascript', ['-e', `tell application "Safari" to close (every tab of every window whose URL starts with "http://127.0.0.1:${PUERTO}")`]);
server.close();
