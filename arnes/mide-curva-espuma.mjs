// Curva umbral-relativo vs cobertura, medida en el campo real, para varios vientos.
import { chromium } from 'playwright-core';
import http from 'http'; import fs from 'fs';
const html = fs.readFileSync('/tmp/oceano-prueba.html','utf8');
const server = http.createServer((q,r)=>{ r.writeHead(200,{'Content-Type':'text/html; charset=utf-8'}); r.end(html); });
await new Promise(r=>server.listen(8936,r));
const browser = await chromium.launch({ executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  args:['--no-sandbox','--use-angle=metal','--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport:{width:400,height:250} });
const errores=[]; page.on('pageerror',e=>errores.push(e.message));
await page.goto('http://127.0.0.1:8936/');
await page.waitForTimeout(14000);
const OBJ = [0.0005,0.001,0.002,0.005,0.01,0.02,0.05,0.10,0.20,0.30];
console.log('objetivos W:', OBJ.map(x=>(x*100).toFixed(2)+'%').join(' '));
for (const U of [5,8,12,20,26,30]){
  await page.evaluate(u => window.__apply({ velocidadViento:u, swellAltura:0, escalaAltura:1,
    peso0:1, peso1:1, peso2:1, derivaEspuma:0.3, corteEspuma:1.0 }), U);
  await page.waitForTimeout(12000);
  const r = await page.evaluate(o => window.__espumaCurva(o), OBJ);
  console.log(`U=${String(U).padEnd(3)} media=${r.media.toExponential(2)}  c=[${r.c.map(x=>x.toFixed(2)).join(', ')}]`);
}
console.log('errores:', errores.length?errores.join(' || '):'ninguno');
await browser.close(); server.close();
