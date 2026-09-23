import { chromium } from 'playwright-core';
import http from 'http'; import fs from 'fs';
const html = fs.readFileSync('/tmp/oceano-prueba.html','utf8');
const server = http.createServer((q,r)=>{ r.writeHead(200,{'Content-Type':'text/html; charset=utf-8'}); r.end(html); });
await new Promise(r=>server.listen(8942,r));
const browser = await chromium.launch({ executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  args:['--no-sandbox','--use-angle=metal','--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport:{width:360,height:220} });
const errores=[]; page.on('pageerror',e=>errores.push(e.message));
await page.goto('http://127.0.0.1:8942/');
await page.waitForTimeout(14000);
console.log('correlación espuma-altura: positiva = en la cresta, negativa = en el seno\n');
for (const d of [0.3, 0.0, 1.0]){
  await page.evaluate(dd => window.__apply({ preajuste:'Mar picado', derivaEspuma:dd }), d);
  await page.waitForTimeout(16000);
  const r = await page.evaluate(() => window.__espumaAltura());
  console.log(`derivaEspuma = ${r.deriva}`);
  for (const c of r.cascadas)
    console.log(`   parche ${String(c.L).padStart(4)} m: correl=${String(c.correlacion).padStart(6)}  altura media=${c.alturaMedia}  altura donde hay espuma=${c.alturaDondeHayEspuma}  (σ=${c.desvAltura}, ${(c.fraccionConEspuma*100).toFixed(1)}% de téxeles)`);
}
console.log('\nerrores:', errores.length?errores.join(' || '):'ninguno');
await browser.close(); server.close();
