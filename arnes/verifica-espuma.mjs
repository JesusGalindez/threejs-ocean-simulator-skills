// Cobertura de espuma medida frente a la ley de cabrillas de Monahan (§ bloque espuma).
import { chromium } from 'playwright-core';
import http from 'http'; import fs from 'fs';
const html = fs.readFileSync('/tmp/oceano-prueba.html','utf8');
const server = http.createServer((q,r)=>{ r.writeHead(200,{'Content-Type':'text/html; charset=utf-8'}); r.end(html); });
await new Promise(r=>server.listen(8935,r));
const errores=[];
const browser = await chromium.launch({ executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  args:['--no-sandbox','--use-angle=metal','--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport:{width:420,height:260} });
page.on('pageerror', e=>errores.push('pageerror: '+e.message));
page.on('console', m=>{ if(m.type()==='error' && !m.text().includes('favicon')) errores.push('console.error: '+m.text()); });
await page.goto('http://127.0.0.1:8935/');
await page.waitForTimeout(14000);
console.log('ARRANQUE:', errores.length ? errores.join(' || ') : 'sin errores');
console.log('\nU    W Monahan   umbral c   cobertura medida   suave   media del campo');
for (const U of [5,8,12,16,20,26,30]){
  await page.evaluate(u => window.__apply({ velocidadViento:u, corteEspuma:1.0, swellAltura:0,
    escalaAltura:1, peso0:1, peso1:1, peso2:1, derivaEspuma:0.3 }), U);
  await page.waitForTimeout(12000);   // deja que la espuma alcance su régimen
  const e = await page.evaluate(() => window.__espuma());
  console.log(`${String(U).padEnd(4)} ${(e.monahan*100).toFixed(2).padStart(7)}%  ${e.umbralRel.toFixed(2).padStart(7)}    ${(e.cobertura*100).toFixed(2).padStart(7)}%       ${(e.coberturaSuave*100).toFixed(2).padStart(6)}%  ${e.media.toExponential(2)}`);
}
console.log('\nerrores:', errores.length ? errores.join(' || ') : 'ninguno');
await browser.close(); server.close();
