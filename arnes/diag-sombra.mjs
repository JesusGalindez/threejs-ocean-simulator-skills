import { chromium } from 'playwright-core';
import http from 'http'; import fs from 'fs';
const html = fs.readFileSync('/tmp/oceano-prueba.html','utf8');
const server = http.createServer((q,r)=>{ r.writeHead(200,{'Content-Type':'text/html; charset=utf-8'}); r.end(html); });
await new Promise(r=>server.listen(8940,r));
const browser = await chromium.launch({ executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  args:['--no-sandbox','--use-angle=metal','--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport:{width:400,height:250} });
const errores=[]; page.on('pageerror',e=>errores.push(e.message));
await page.goto('http://127.0.0.1:8940/');
await page.waitForTimeout(14000);
for (const pre of ['Brisa de tarde','Mar picado','Temporal']){
  await page.evaluate(p => window.__apply({preajuste:p}), pre);
  await page.waitForTimeout(7000);
  const s = await page.evaluate(() => window.__sombra());
  console.log(`${pre}: cobertura=${s.cobertura} densidad=${s.densidad} escala=${s.escala} sol=${s.elevSol}° altura=${s.altura}`);
  console.log(`   mapa completo  min=${s.min} media=${s.media} max=${s.max}`);
  console.log(`   centro ±250 m  min=${s.centroMin} media=${s.centroMedia} max=${s.centroMax}`);
  console.log(`   histograma (0-255 en 8 cubos, %): ${s.hist.join(' ')}`);
}
console.log('errores:', errores.length?errores.join(' || '):'ninguno');
await browser.close(); server.close();
