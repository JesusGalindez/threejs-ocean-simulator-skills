// Restricción 5: estimateHs (JS) debe coincidir con la varianza real del campo en GPU.
// __hs() devuelve "valor|sucio|limpio"; se espera a que esté limpio antes de comparar.
import { chromium } from 'playwright-core';
import http from 'http'; import fs from 'fs';
const html = fs.readFileSync('/tmp/oceano-prueba.html','utf8');
const server = http.createServer((q,r)=>{ r.writeHead(200,{'Content-Type':'text/html; charset=utf-8'}); r.end(html); });
await new Promise(r=>server.listen(8933,r));
const errores = [];
const browser = await chromium.launch({ executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  args:['--no-sandbox','--use-angle=metal','--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport:{width:420,height:260} });
page.on('pageerror', e=>errores.push('pageerror: '+e.message));
page.on('console', m=>{ if(m.type()==='error' && !m.text().includes('favicon')) errores.push('console.error: '+m.text()); });
await page.goto('http://127.0.0.1:8933/');
await page.waitForTimeout(14000);
console.log('ARRANQUE:', errores.length ? errores.join(' || ') : 'sin errores');
console.log('tipo de textura:', (await page.evaluate(()=>window.__varianza())).tipo);

async function hsLimpio(intentos = 12){
  for (let i = 0; i < intentos; i++){
    const t = await page.evaluate(()=>window.__hs());
    const [v, est] = t.split('|');
    if (est === 'limpio') return parseFloat(v);
    await page.waitForTimeout(2500);
  }
  return parseFloat((await page.evaluate(()=>window.__hs())).split('|')[0]);
}
async function hsGpu(){
  const v = await page.evaluate(()=>window.__varianza());
  return 4 * Math.sqrt(v.cascadas.reduce((a,c)=>a+c.varianza,0));
}
async function aplica(cfg){ await page.evaluate(c=>window.__apply(c), cfg); await page.waitForTimeout(6000); }

console.log('\nHs de estimateHs (JS) frente a la varianza medida del campo en GPU:');
console.log('U     swell  Hs JS    Hs GPU   error');
for (const [U, sw] of [[8,0],[12,0],[20,0],[30,0],[12,1.2],[3.5,3.2]]){
  await aplica({ velocidadViento:U, swellAltura:sw, escalaAltura:1, peso0:1, peso1:1, peso2:1,
                 alineacion:4, contraviento:0.10, madurez:0.84 });
  const js = await hsLimpio(), gpu = await hsGpu();
  console.log(`${String(U).padEnd(5)} ${String(sw).padEnd(6)} ${js.toFixed(3)}    ${gpu.toFixed(3)}    ${((gpu/js-1)*100).toFixed(1)}%`);
}
console.log('\n¿alineación mueve la altura real en GPU? (U=12, sin swell)');
for (const a of [0.5, 4, 12]){
  await aplica({ velocidadViento:12, swellAltura:0, alineacion:a });
  console.log(`  align=${String(a).padEnd(4)} Hs GPU=${(await hsGpu()).toFixed(3)}  Hs JS=${(await hsLimpio()).toFixed(3)}`);
}
console.log('\nerrores finales:', errores.length ? errores.join(' || ') : 'ninguno');
await browser.close(); server.close();
