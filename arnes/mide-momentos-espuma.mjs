// Curva cuantil + momentos del campo de espuma, barriendo viento y los cuatro
// controles a los que está atada la tabla UMBRAL_MONAHAN. Salida en JSON para
// ajustar fuera del navegador.
import { chromium } from 'playwright-core';
import http from 'http'; import fs from 'fs';
const html = fs.readFileSync('/tmp/oceano-prueba.html','utf8');
const server = http.createServer((q,r)=>{ r.writeHead(200,{'Content-Type':'text/html; charset=utf-8'}); r.end(html); });
await new Promise(r=>server.listen(8937,r));
const browser = await chromium.launch({ executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  args:['--no-sandbox','--use-angle=metal','--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport:{width:380,height:240} });
const errores=[]; page.on('pageerror',e=>errores.push(e.message));
await page.goto('http://127.0.0.1:8937/');
await page.waitForTimeout(14000);

const OBJ=[0.0002,0.0005,0.001,0.002,0.005,0.01,0.02,0.05,0.10,0.20,0.30,0.40];
const BASE={ swellAltura:0, escalaAltura:1, peso0:1, peso1:1, peso2:1, derivaEspuma:0.3,
             corteEspuma:1.0, ganancia:1.2, disipacion:0.35, umbralJacobiano:0.86, choppiness:1.30 };
const CASOS=[];
for (const U of [5,8,12,20,26,30]) CASOS.push({...BASE, velocidadViento:U});
for (const g of [0.6, 2.5])  CASOS.push({...BASE, velocidadViento:12, ganancia:g});
for (const d of [0.15, 0.8]) CASOS.push({...BASE, velocidadViento:12, disipacion:d});
for (const j of [0.70, 1.10]) CASOS.push({...BASE, velocidadViento:12, umbralJacobiano:j});
for (const ch of [0.8, 2.0])  CASOS.push({...BASE, velocidadViento:12, choppiness:ch});
for (const g of [0.6, 2.5])  CASOS.push({...BASE, velocidadViento:22, ganancia:g});

const datos=[];
for (const cfg of CASOS){
  await page.evaluate(c => window.__apply(c), cfg);
  await page.waitForTimeout(13000);
  const r = await page.evaluate(o => window.__espumaCurva(o), OBJ);
  datos.push(r);
  console.log(`U=${String(r.viento).padEnd(4)} gan=${r.ganancia} dis=${r.disipacion} J=${r.umbralJ} chop=${r.choppiness}  media=${r.media.toExponential(2)} m2/m2=${(r.media2/(r.media*r.media)).toFixed(2)} mojada=${(r.mojada*100).toFixed(1)}%`);
}
fs.writeFileSync('/tmp/momentos-espuma.json', JSON.stringify({objetivos:OBJ, datos}, null, 1));
console.log('\nguardado /tmp/momentos-espuma.json  ·  errores:', errores.length?errores.join(' || '):'ninguno');
await browser.close(); server.close();
