// F0 de docs/plan-rendimiento.md: coste por pasada en GPU real (Safari, vía
// safari-sonda.mjs). Por cada escena y nivel de resolución hace dos pasadas:
//   limpia — sin instrumentar: intervalo entre fotogramas (p50/p95) y CPU de frame().
//   perfil — con perfil-pasadas.js activo: ms por sección.
// Uso: node perfil-pasadas.mjs [html] [segundos]
// Resultado: tabla en consola y JSON completo en /tmp/perfil-pasadas.json.
import fs from 'fs';
import { spawnSync } from 'child_process';
import { fileURLToPath } from 'url';

const AQUI = fileURLToPath(new URL('.', import.meta.url));
const HTML = process.argv[2] || '';
const SEG = +(process.argv[3] || 12);
const instala = fs.readFileSync(AQUI + 'perfil-pasadas.js', 'utf8');

const ESCENAS = [['brisa', 'Brisa de tarde'], ['temporal', 'Temporal']];
// Nivel 0 = 100 % con MSAA 4 (Alta); nivel 3 = 72 % sin MSAA (donde se queda Media hoy).
const NIVELES = [0, 3];
const ESPERA = 6;

const escenas = [];
for (const [corto, preajuste] of ESCENAS)
  for (const nivel of NIVELES)
    for (const activo of [false, true])
      escenas.push({
        nombre: `${corto}-n${nivel}-${activo ? 'perfil' : 'limpia'}`,
        cfg: { preajuste, flotadores: true, tope30: false },   // sin tope: se mide lo que da la GPU
        antes: `if (!window.__perfil){ ${instala} }
                __perfil.fijaNivel(${nivel}); __perfil.reinicia(false);
                setTimeout(() => __perfil.reinicia(${activo}), ${(ESPERA - 0.5) * 1000});`,
        espera: ESPERA, fps: SEG,
        medir: '__perfil.informe()',
      });
fs.writeFileSync('/tmp/escenas-perfil.json', JSON.stringify(escenas, null, 1));

const args = [AQUI + 'safari-sonda.mjs', '/tmp/escenas-perfil.json'];
if (HTML) args.push(HTML, 'perfil'); else args.push(AQUI + '../oceano-fft-threejs.html', 'perfil');
const r = spawnSync('node', args, { encoding: 'utf8', maxBuffer: 64 << 20 });
if (r.status !== 0) { console.error(r.stderr); process.exit(1); }

const informes = [];
for (const linea of r.stdout.split('\n')) {
  if (!linea.startsWith('{')) { if (linea.trim()) console.log(linea); continue; }
  const o = JSON.parse(linea);
  if (o.extra) informes.push(o);
  else console.log(linea);   // errores de consola, excepciones
}
fs.writeFileSync('/tmp/perfil-pasadas.json', JSON.stringify(informes, null, 1));

for (const o of informes) {
  const x = o.extra;
  console.log(`\n== ${o.nombre}  (${x.buffer}, nivel ${x.nivelRes}, ${x.modo}, ${x.gpu})`);
  if (o.errores && o.errores.length) console.log('   errores:', o.errores);
  if (!x.perfilando) {
    console.log(`   ${o.fps} fps · intervalo p50 ${x.intervalo.p50} ms, p95 ${x.intervalo.p95}, máx ${x.intervalo.max}` +
                ` · CPU frame() p50 ${x.cpuFrame.p50} ms · ${x.llamadas} llamadas, ${x.triangulos} triángulos`);
    continue;
  }
  for (const [k, v] of Object.entries(x.secciones))
    console.log(`   ${k.padEnd(16)} ${String(v.porFotograma).padStart(7)} ms/fot  (${v.porVez} ms × ${v.veces}${v.cpuPorVez !== undefined ? `, CPU ${v.cpuPorVez}` : ''})`);
}
