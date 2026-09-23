// Incrusta el generador del velero (velero/src, TypeScript) en oceano-fft-threejs.html.
//
// El velero vive en velero/ como proyecto propio (app de inspección con Vite). El mar
// es un solo HTML para CodePen, así que aquí se empaqueta velero/src/boat/Boat.ts con
// esbuild, con three y three/addons como externos, y se reescribe como una función que
// recibe THREE y los addons que usa. El resultado va entre los marcadores
//   /* VELERO:INICIO */ ... /* VELERO:FIN */
// del HTML. No editar ese bloque a mano: se edita velero/src y se vuelve a correr esto.
//
// Uso: node arnes/incrusta-velero.mjs
import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';

const DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const HTML = path.join(DIR, 'oceano-fft-threejs.html');
const require = createRequire(path.join(DIR, 'velero', 'package.json'));
const esbuild = require('esbuild');

const res = await esbuild.build({
  entryPoints: [path.join(DIR, 'velero/src/boat/Boat.ts')],
  bundle: true, format: 'esm', write: false, target: 'es2020',
  external: ['three', 'three/addons/*'], legalComments: 'none', charset: 'utf8',
});
let js = res.outputFiles[0].text;

// Importaciones del paquete -> parámetros de la función envolvente.
const importsAddons = [];
js = js.replace(/^import \* as (\w+) from "three";\n/gm, (_, n) => `const ${n} = THREE_;\n`);
js = js.replace(/^import \{([^}]+)\} from "(three\/addons\/[^"]+)";\n/gm, (_, nombres, ruta) => {
  const pares = nombres.split(',').map(s => s.trim()).filter(Boolean).map(s => {
    const [orig, alias] = s.split(/\s+as\s+/);
    return { orig, alias: alias || orig };
  });
  for (const p of pares) importsAddons.push({ orig: p.orig, ruta });
  return `const { ${pares.map(p => p.orig === p.alias ? p.orig : `${p.orig}: ${p.alias}`).join(', ')} } = addons_;\n`;
});
if (/^import /m.test(js)) throw new Error('importación sin tratar:\n' + js.match(/^import .*$/m)[0]);
const exp = js.match(/^export \{([^}]+)\};\s*$/m);
if (!exp) throw new Error('no encuentro el export del paquete');
js = js.replace(exp[0], `return {${exp[1]}};`);

const unicos = [...new Map(importsAddons.map(i => [i.orig, i])).values()];
const lineasImport = unicos.map(i => `import { ${i.orig} as vel${i.orig} } from '${i.ruta}';`);
// Compactado: sin los comentarios (en inglés) del proyecto del velero; es código
// generado y el legible es velero/src.
const cuerpo = (await esbuild.transform(
  `const VELERO = ((THREE_, addons_) => {\n${js}})(THREE, { ${unicos.map(i => `${i.orig}: vel${i.orig}`).join(', ')} });`,
  { minifyWhitespace: true, legalComments: 'none', target: 'es2020', charset: 'utf8' })).code.trim();
const bloque = `/* VELERO:INICIO */
/* Generador del velero, empaquetado desde velero/src por arnes/incrusta-velero.mjs.
   No se edita aquí: se cambia velero/src y se regenera. Ejes del velero: +X proa,
   +Y arriba, +Z estribor; y = 0 es su flotación de diseño. */
${lineasImport.join('\n')}
${cuerpo}
/* VELERO:FIN */`;

let html = fs.readFileSync(HTML, 'utf8');
const re = /\/\* VELERO:INICIO \*\/[\s\S]*?\/\* VELERO:FIN \*\//;
if (!re.test(html)) throw new Error('faltan los marcadores VELERO:INICIO / VELERO:FIN en el HTML');
html = html.replace(re, () => bloque);
fs.writeFileSync(HTML, html);
console.log(`velero incrustado: ${(bloque.length / 1024).toFixed(1)} KB, addons: ${unicos.map(i => i.orig).join(', ')}`);
