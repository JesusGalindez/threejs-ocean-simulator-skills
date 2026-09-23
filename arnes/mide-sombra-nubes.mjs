// ¿La sombra de nubes hace algo, y cuánto? A/B del propio control con la misma
// cámara. Diferencia media de luminancia sobre la zona de agua.
import { chromium } from 'playwright-core';
import http from 'http'; import fs from 'fs'; import zlib from 'zlib';
const html = fs.readFileSync('/tmp/oceano-prueba.html','utf8');
const server = http.createServer((q,r)=>{ r.writeHead(200,{'Content-Type':'text/html; charset=utf-8'}); r.end(html); });
await new Promise(r=>server.listen(8939,r));
const browser = await chromium.launch({ executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  args:['--no-sandbox','--use-angle=metal','--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport:{width:500,height:320} });
const errores=[]; page.on('pageerror',e=>errores.push(e.message));
await page.goto('http://127.0.0.1:8939/');
await page.waitForTimeout(14000);
await page.keyboard.press('h'); await page.waitForTimeout(300);

// Estadística de una captura: media y desviación de luminancia en la mitad inferior
// (agua), a partir del PNG decodificado en la propia página.
async function stats(nombre){
  const buf = await page.screenshot();
  fs.writeFileSync(`/tmp/${nombre}.png`, buf);
  return await page.evaluate(async b64 => {
    const img = new Image();
    img.src = 'data:image/png;base64,' + b64;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.width; c.height = img.height;
    const g = c.getContext('2d'); g.drawImage(img, 0, 0);
    const y0 = Math.floor(img.height * 0.45);
    const d = g.getImageData(0, y0, img.width, img.height - y0).data;
    let s = 0, s2 = 0, n = d.length / 4;
    for (let i = 0; i < d.length; i += 4){
      const l = 0.299*d[i] + 0.587*d[i+1] + 0.114*d[i+2];
      s += l; s2 += l*l;
    }
    const m = s/n;
    return { media: m, desv: Math.sqrt(s2/n - m*m) };
  }, buf.toString('base64'));
}

const VISTAS = [
  ['picado-alto',  { preajuste:'Mar picado', camara:[0,140,150], objetivo:[0,0,-60] }],
  ['picado-medio', { preajuste:'Mar picado', camara:[0,45,90],   objetivo:[0,0,-40] }],
  ['temporal-alto',{ preajuste:'Temporal',   camara:[0,160,170], objetivo:[0,0,-70] }],
];
console.log('vista            sin sombra (media/desv)   con sombra (media/desv)   Δmedia  Δdesv');
for (const [nom, cfg] of VISTAS){
  await page.evaluate(c => window.__apply({...c, sombraNubes:0}), cfg);
  await page.waitForTimeout(9000);
  const a = await stats(nom + '-sin');
  await page.evaluate(() => window.__apply({ sombraNubes:1 }));
  await page.waitForTimeout(9000);
  const b = await stats(nom + '-con');
  console.log(`${nom.padEnd(16)} ${a.media.toFixed(1).padStart(7)} / ${a.desv.toFixed(1).padStart(5)}        ${b.media.toFixed(1).padStart(7)} / ${b.desv.toFixed(1).padStart(5)}      ${((b.media/a.media-1)*100).toFixed(1).padStart(6)}%  ${((b.desv/a.desv-1)*100).toFixed(1).padStart(6)}%`);
}
console.log('\nerrores:', errores.length?errores.join(' || '):'ninguno');
await browser.close(); server.close();
