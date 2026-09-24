// Caza del factor 2: ejecuta estimateHs (extraído del HTML) vs validador, por bandas.
import fs from 'fs';
import { fileURLToPath } from 'url';
const PI = Math.PI;
const src = fs.readFileSync(fileURLToPath(new URL('..', import.meta.url)).replace(/\/$/, '') + '/oceano-fft-threejs.html', 'utf8');
// Extrae el cuerpo de estimateHs y lo adapta: P/sim/swellA/hsValue como parámetros.
let cuerpo = src.match(/function estimateHs\(\)\{([\s\S]*?)\n\}/)[1];
const fabrica = new Function('P', 'sim', 'estado',
  'const PI = Math.PI;\n' +
  'let swellA = 0, hsValue = 0, hsDirty = true;\n' +
  'function swellPeak(){ return Math.pow(2 * PI / Math.max(P.swellPeriodo, 1), 2) / 9.81; }\n' +
  cuerpo + '\nestado.hsValue = hsValue; estado.swellA = swellA;'
);
function corre(V, om) {
  const P = { direccionViento: 45, swellDireccion: 200, velocidadViento: V, corteOndaCorta: 0.03, peso0: 1, peso1: 1, peso2: 1, resolucion: 256, swellAncho: 0.16, swellPeriodo: 13, swellAltura: 0, swellDispersion: 34, escalaAltura: 1, alineacion: 4, contraviento: 0.1, madurez: om };
  const sim = { cascades: [
    { L: 1200, kmin: 0, kmax: 2 * PI / 50 }, { L: 180, kmin: 2 * PI / 50, kmax: 2 * PI / 3.2 }, { L: 30, kmin: 2 * PI / 3.2, kmax: 1e6 },
  ]};
  const estado = {};
  fabrica(P, sim, estado);
  return estado.hsValue;
}
for (const V of [8, 12, 20, 30]) console.log(`V=${V}: estimateHs extraído = ${corre(V, 0.84).toFixed(3)} (navegador: ${{8:1.945,12:4.365,20:12.020,30:27.213}[V]}, validador: ${{8:0.98,12:2.20,20:6.11,30:14.07}[V]})`);
