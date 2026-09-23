// Mar congelado, se alterna solo sombraNubes. Todo el volcado va por ganchos:
// page.evaluate corre en el ámbito de la página y el módulo no expone nada.
import { chromium } from 'playwright-core';
import http from 'http'; import fs from 'fs';
const html = fs.readFileSync('/tmp/oceano-prueba.html','utf8');
const server = http.createServer((q,r)=>{ r.writeHead(200,{'Content-Type':'text/html; charset=utf-8'}); r.end(html); });
await new Promise(r=>server.listen(8941,r));
const browser = await chromium.launch({ executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  args:['--no-sandbox','--use-angle=metal','--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport:{width:400,height:260} });
const errores=[]; page.on('pageerror',e=>errores.push(e.message));
await page.goto('http://127.0.0.1:8941/');
await page.waitForTimeout(14000);
await page.evaluate(() => window.__apply({ preajuste:'Mar picado', camara:[0,80,60], objetivo:[0,0,-30] }));
await page.waitForTimeout(9000);
await page.evaluate(() => window.__apply({ pausa:true }));
await page.waitForTimeout(5000);
// Sin panel ni HUD: si no, la luminancia se mide sobre píxeles estáticos y diluye
// la señal (fue lo que pasó en la primera pasada).
await page.keyboard.press('h');
await page.evaluate(() => { const h = document.getElementById('hud'); if (h) h.hidden = true; });
await page.waitForTimeout(600);
const s = await page.evaluate(() => window.__sombra());
console.log('fuerza=%s  texEsRT=%s  enMaterial=%j', s.fuerza, s.texEsRT, s.enMaterial);
console.log('centro=%j  camara=%j', s.centro, s.camara);
console.log('sombra 150 m delante: uv=%j valor=%s (de 255)', s.sombraDelante.uv, s.sombraDelante.valor);
console.log('centro del mapa ±250 m: min=%s media=%s max=%s', s.centroMin, s.centroMedia, s.centroMax);

async function media(nombre){
  const buf = await page.screenshot();
  fs.writeFileSync(`/tmp/${nombre}.png`, buf);
  return await page.evaluate(async b64 => {
    const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    const g = c.getContext('2d'); g.drawImage(img, 0, 0);
    const y0 = Math.floor(img.height * 0.4);
    const d = g.getImageData(0, y0, img.width, img.height - y0).data;
    let s = 0, s2 = 0; const n = d.length / 4;
    for (let i = 0; i < d.length; i += 4){
      const l = 0.299*d[i]+0.587*d[i+1]+0.114*d[i+2]; s += l; s2 += l*l;
    }
    const m = s/n;
    return { media: m, desv: Math.sqrt(Math.max(s2/n - m*m, 0)) };
  }, buf.toString('base64'));
}
console.log('\nmar congelado, alternando el control:');
for (const f of [0, 1, 0, 1]){
  await page.evaluate(v => window.__apply({ sombraNubes:v }), f);
  await page.waitForTimeout(4000);
  const r = await media('cong-'+f);
  console.log(`  sombraNubes=${f}  media = ${r.media.toFixed(2)}   desviación = ${r.desv.toFixed(2)}`);
}
console.log('errores:', errores.length?errores.join(' || '):'ninguno');
await browser.close(); server.close();
