// La prueba que distingue el umbral adaptativo de la tabla estática: la cobertura
// debe seguir a Monahan aunque los controles de espuma estén fuera de su valor por
// defecto. Con la tabla esto no podía funcionar, porque estaba calibrada para ellos.
import { chromium } from 'playwright-core';
import http from 'http'; import fs from 'fs';
const html = fs.readFileSync('/tmp/oceano-prueba.html','utf8');
const server = http.createServer((q,r)=>{ r.writeHead(200,{'Content-Type':'text/html; charset=utf-8'}); r.end(html); });
await new Promise(r=>server.listen(8938,r));
const browser = await chromium.launch({ executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  args:['--no-sandbox','--use-angle=metal','--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport:{width:380,height:240} });
const errores=[]; page.on('pageerror',e=>errores.push(e.message));
await page.goto('http://127.0.0.1:8938/');
await page.waitForTimeout(14000);
const BASE={ swellAltura:0, escalaAltura:1, peso0:1, peso1:1, peso2:1, derivaEspuma:0.3,
             corteEspuma:1.0, ganancia:1.2, disipacion:0.35, umbralJacobiano:0.86, choppiness:1.30,
             velocidadViento:12 };
const CASOS=[
  ['por defecto',        {}],
  ['generación 0.6',     {ganancia:0.6}],
  ['generación 2.5',     {ganancia:2.5}],
  ['disipación 0.15',    {disipacion:0.15}],
  ['disipación 0.8',     {disipacion:0.8}],
  ['umbral plegado 0.75',{umbralJacobiano:0.75}],
  ['umbral plegado 1.0', {umbralJacobiano:1.0}],
  ['choppiness 0.9',     {choppiness:0.9}],
  ['choppiness 2.0',     {choppiness:2.0}],
  ['viento 20, gen 2.5', {velocidadViento:20, ganancia:2.5}],
];
console.log('Objetivo de Monahan a viento 12 = 1.84 %  (a viento 20 = 10.49 %)\n');
console.log('caso                    p mojada  umbral c  cobertura   error');
for (const [nom, mod] of CASOS){
  await page.evaluate(c => window.__apply(c), {...BASE, ...mod});
  await page.waitForTimeout(13000);
  const e = await page.evaluate(() => window.__espuma());
  console.log(`${nom.padEnd(22)} ${(e.pMojada*100).toFixed(1).padStart(6)}%  ${e.umbralRel.toFixed(2).padStart(7)}   ${(e.cobertura*100).toFixed(2).padStart(6)}%  ${((e.cobertura/e.monahan-1)*100).toFixed(0).padStart(6)}%`);
}
console.log('\nerrores:', errores.length?errores.join(' || '):'ninguno');
await browser.close(); server.close();
