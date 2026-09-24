// Incrusta el yate D50 (yate/d50.js) en oceano-fft-threejs.html.
//
// El yate vive en yate/ con su visor propio. El mar es un solo HTML para CodePen, así que
// aquí se copia d50.js tal cual (es JS legible, sin compilar) dentro de una función que
// recibe THREE y RoundedBoxGeometry, y se deja entre los marcadores
//   /* YATE:INICIO */ ... /* YATE:FIN */
// del HTML. No editar ese bloque a mano: se edita yate/d50.js y se vuelve a correr esto.
//
// Uso: node arnes/incrusta-yate.mjs
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const HTML = path.join(DIR, 'oceano-fft-threejs.html');
let js = fs.readFileSync(path.join(DIR, 'yate/d50.js'), 'utf8');

const IMPORTS = [
  "import * as THREE from 'three';\n",
  "import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';\n",
];
for (const i of IMPORTS) {
  if (!js.includes(i)) throw new Error('d50.js ha cambiado sus importaciones: ' + i.trim());
  js = js.replace(i, '');
}
if (/^import /m.test(js)) throw new Error('importación sin tratar:\n' + js.match(/^import .*$/m)[0]);
const exportados = [...js.matchAll(/^export (?:function|const) (\w+)/gm)].map(m => m[1]);
js = js.replace(/^export /gm, '');

const bloque = `/* YATE:INICIO */
/* Yate De Antonio D50 Coupé, copiado de yate/d50.js por arnes/incrusta-yate.mjs.
   No se edita aquí: se cambia yate/d50.js y se regenera. Ejes del yate: +X proa,
   +Y arriba, +Z estribor; y = 0 es su flotación de diseño. */
import { RoundedBoxGeometry as yateRoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
const YATE = ((THREE, RoundedBoxGeometry) => {
${js.trim()}
return { ${exportados.join(', ')} };
})(THREE, yateRoundedBoxGeometry);
/* YATE:FIN */`;

let html = fs.readFileSync(HTML, 'utf8');
const re = /\/\* YATE:INICIO \*\/[\s\S]*?\/\* YATE:FIN \*\//;
if (!re.test(html)) throw new Error('faltan los marcadores YATE:INICIO / YATE:FIN en el HTML');
html = html.replace(re, () => bloque);
fs.writeFileSync(HTML, html);
console.log(`yate incrustado: ${(bloque.length / 1024).toFixed(1)} KB, exporta: ${exportados.join(', ')}`);
