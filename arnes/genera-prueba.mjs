// Genera copia de prueba con ganchos __apply/__rebuild a partir del ORIGINAL.
// El original jamás se modifica. Falla ruidosamente si el ancla no es única.
// Uso: node genera-prueba.mjs [salida.html]
import fs from 'fs';
import { fileURLToPath } from 'url';

// Carpeta del repo, a partir de la de este script (arnes/).
const DIR = fileURLToPath(new URL('..', import.meta.url)).replace(/\/$/, '');
const ORIG = DIR + '/oceano-fft-threejs.html';
const SALIDA = process.argv[2] || '/tmp/oceano-prueba.html';
const src = fs.readFileSync(ORIG, 'utf8');

if (src.includes('__apply') || src.includes('__rebuild') || src.includes('__info')) {
  console.error('FALLO: el original ya contiene ganchos. Revisar antes de seguir.');
  process.exit(1);
}

const ANCLA = 'document.getElementById(\'boot\').remove();';
const veces = src.split(ANCLA).length - 1;
if (veces !== 1) { console.error(`FALLO: ancla aparece ${veces} veces, se esperaba 1`); process.exit(1); }

const GANCHOS = `/* ===== GANCHOS DE PRUEBA (solo en copia generada, §5.2) ===== */
// Las pruebas fijan su calidad: sin esto la calidad automática la cambiaba a los ~8 s.
if (typeof autoCal !== 'undefined') autoCal.fase = -1;
window.__errores = [];
addEventListener('error', e => window.__errores.push('error: ' + e.message));
addEventListener('unhandledrejection', e => window.__errores.push('rechazo: ' + (e.reason && e.reason.message || e.reason)));
// Aplica parámetros (los mismos nombres que P y actions.preajuste) y sincroniza.
window.__apply = function (cfg) {
  if (!cfg) return Object.keys(PRESETS);
  if (cfg.preajuste) applyPreset(cfg.preajuste);
  for (const k of Object.keys(cfg)) {
    if (k === 'preajuste' || k === 'camara' || k === 'objetivo') continue;
    if (k in P) P[k] = cfg[k];
  }
  if (cfg.camara) camera.position.set(cfg.camara[0], cfg.camara[1], cfg.camara[2]);
  if (cfg.objetivo) controls.target.set(cfg.objetivo[0], cfg.objetivo[1], cfg.objetivo[2]);
  camera.fov = P.fov; camera.updateProjectionMatrix();
  sim.markDirty(); updateSun(); syncUniforms(); refresh();
  return true;
};
// Reconstruye la simulación (resolución / nº cascadas) como hace la GUI.
window.__rebuild = function (cfg) {
  if (cfg) window.__apply(cfg);
  buildSim(); syncUniforms(); refresh();
  return P.resolucion + 'x' + P.cascadas;
};
// Varianza espacial real del agua en GPU (canal G = altura), por cascada.
// Es la comprobación de la restricción 5: debe coincidir con estimateHs.
window.__varianza = function () {
  const out = [];
  const flotante = sim.cascades[0].disp.texture.type === THREE.FloatType;
  for (const c of sim.cascades) {
    const N = P.resolucion;
    const buf = flotante ? new Float32Array(N * N * 4) : new Uint16Array(N * N * 4);
    renderer.readRenderTargetPixels(c.disp, 0, 0, N, N, buf);
    let m = 0, m2 = 0; const n = N * N;
    for (let i = 0; i < n; i++) {
      const h = flotante ? buf[i * 4 + 1] : THREE.DataUtils.fromHalfFloat(buf[i * 4 + 1]);
      m += h; m2 += h * h;
    }
    m /= n; m2 /= n;
    out.push({ L: c.L, varianza: m2 - m * m });
  }
  return { tipo: flotante ? 'float' : 'half', cascadas: out };
};
// Estadística del jacobiano J (canal .w de norm) por cascada: media, mínimo y
// fracción de texeles por debajo de 0.86/0.5/0.0. Para calibrar umbrales.
// Cobertura de espuma medida en el campo real: fracción de téxeles por encima del
// umbral relativo, igual que hace WATER_FRAG. Sirve para contrastar contra la ley de
// cabrillas de Monahan que fija uUmbralRel.
window.__espuma = function () {
  const flotante = sim.cascades[0].disp.texture.type === THREE.FloatType;
  const N = P.resolucion;
  const mezcla = waterUniforms.uFoamMix.value.toArray(); // la misma mezcla que el shader
  const campo = new Float64Array(N * N);
  for (let ci = 0; ci < sim.cascades.length; ci++) {
    const c = sim.cascades[ci];
    const buf = flotante ? new Float32Array(N * N * 4) : new Uint16Array(N * N * 4);
    renderer.readRenderTargetPixels(c.norm[c.ping], 0, 0, N, N, buf);
    // Las cascadas tienen parches distintos; se superponen téxel a téxel, que es
    // una aproximación (el agua las muestrea en coordenadas de mundo). Basta para
    // estadística de cobertura.
    for (let i = 0; i < N * N; i++) {
      const f = flotante ? buf[i * 4 + 2] : THREE.DataUtils.fromHalfFloat(buf[i * 4 + 2]);
      campo[i] += f * mezcla[ci];
    }
  }
  let media = 0;
  for (let i = 0; i < N * N; i++) media += campo[i];
  media /= N * N;
  // Mismo umbral que deduce el shader: p = 2*media^2/media2, c = -ln(W/p)/p.
  let media2 = 0;
  for (let i = 0; i < N * N; i++) media2 += campo[i] * campo[i];
  media2 /= N * N;
  const mEsp = Math.max(media, 1e-6);
  const pMoj = Math.min(Math.max(2 * mEsp * mEsp / Math.max(media2, mEsp * mEsp * 1.0001), 1e-4), 1);
  const Wobj = Math.min(Math.max(waterUniforms.uCoberturaW.value, 1e-6), 0.95);
  const cRel = Wobj >= pMoj ? 0 : -Math.log(Wobj / pMoj) / pMoj;
  const corte = P.corteEspuma * cRel * mEsp;
  const suave = Math.max(P.suavidadEspuma * corte, 1e-5);
  let cobertura = 0, visible = 0;
  for (let i = 0; i < N * N; i++) {
    if (campo[i] > corte) cobertura++;
    visible += Math.min(Math.max((campo[i] - corte) / suave, 0), 1);
  }
  const U = Math.max(P.velocidadViento, 1);
  return {
    viento: U,
    monahan: Math.min(3.84e-6 * Math.pow(U, 3.41), 0.30),
    umbralRel: cRel,
    pMojada: pMoj,
    media: media,
    cobertura: cobertura / (N * N),
    coberturaSuave: visible / (N * N)
  };
};

// Curva inversa de cobertura: para una lista de fracciones objetivo devuelve el
// umbral relativo (c = valor/media) que las consigue. Una sola lectura del campo da
// la curva entera, así no hay que barrer umbrales configuración a configuración.
window.__espumaCurva = function (objetivos) {
  const flotante = sim.cascades[0].disp.texture.type === THREE.FloatType;
  const N = P.resolucion;
  const mezcla = waterUniforms.uFoamMix.value.toArray(); // la misma mezcla que el shader
  const campo = new Float64Array(N * N);
  for (let ci = 0; ci < sim.cascades.length; ci++) {
    const c = sim.cascades[ci];
    const buf = flotante ? new Float32Array(N * N * 4) : new Uint16Array(N * N * 4);
    renderer.readRenderTargetPixels(c.norm[c.ping], 0, 0, N, N, buf);
    for (let i = 0; i < N * N; i++) {
      const f = flotante ? buf[i * 4 + 2] : THREE.DataUtils.fromHalfFloat(buf[i * 4 + 2]);
      campo[i] += f * mezcla[ci];
    }
  }
  let media = 0;
  for (let i = 0; i < N * N; i++) media += campo[i];
  media /= N * N;
  const n = N * N;
  // Momentos que un mipmap sí puede dar: media y media de cuadrados. Y la fracción
  // mojada, que es lo que un mipmap NO puede dar (haría falta guardar step() aparte).
  let media2 = 0, mojada = 0;
  for (let i = 0; i < n; i++) { media2 += campo[i] * campo[i]; if (campo[i] > 1e-6) mojada++; }
  media2 /= n; mojada /= n;
  const orden = Array.from(campo).sort((a, b) => b - a);
  return {
    viento: P.velocidadViento,
    ganancia: P.ganancia, disipacion: P.disipacion,
    umbralJ: P.umbralJacobiano, choppiness: P.choppiness,
    media: media, media2: media2, mojada: mojada,
    c: objetivos.map(w => orden[Math.min(n - 1, Math.max(0, Math.floor(w * n)))] / Math.max(media, 1e-12))
  };
};

// Contenido real del mapa de sombra de nubes: si sale todo a 1, la sombra no llega.
window.__sombra = function () {
  const W = 512, buf = new Uint8Array(W * W * 4);
  renderer.readRenderTargetPixels(sombraRT, 0, 0, W, W, buf);
  let mn = 255, mx = 0, s = 0;
  const hist = new Array(8).fill(0);
  for (let i = 0; i < W * W; i++) {
    const v = buf[i * 4];
    if (v < mn) mn = v; if (v > mx) mx = v; s += v;
    hist[Math.min(7, v >> 5)]++;
  }
  // Ventana central: lo que de verdad ve la cámara desde cerca (±250 m de 2000).
  let cmn = 255, cmx = 0, cs = 0, cn = 0;
  const a = Math.floor(W * 0.4375), b = Math.floor(W * 0.5625);
  for (let y = a; y < b; y++) for (let x = a; x < b; x++) {
    const v = buf[(y * W + x) * 4];
    if (v < cmn) cmn = v; if (v > cmx) cmx = v; cs += v; cn++;
  }
  return { min: mn, max: mx, media: +(s / (W * W)).toFixed(1),
           centroMin: cmn, centroMax: cmx, centroMedia: +(cs / cn).toFixed(1),
           hist: hist.map(h => +(h / (W * W) * 100).toFixed(1)),
           centro: [waterUniforms.uSombra.value.x, waterUniforms.uSombra.value.y,
                    waterUniforms.uSombra.value.z],
           fuerza: waterUniforms.uSombraFuerza.value,
           texEsRT: waterUniforms.uSombraTex.value === sombraRT.texture,
           enMaterial: Object.keys(waterMat.uniforms).filter(k => k.indexOf('Sombra') >= 0),
           camara: [+camera.position.x.toFixed(1), +camera.position.y.toFixed(1), +camera.position.z.toFixed(1)],
           // Valor de sombra que le toca al mar 150 m delante de la cámara.
           sombraDelante: (function () {
             const r = waterUniforms.uSombra.value;
             const ux = (camera.position.x - r.x) / (2 * r.z) + 0.5;
             const uz = (camera.position.z - 150 - r.y) / (2 * r.z) + 0.5;
             const px = Math.min(511, Math.max(0, Math.floor(ux * 512)));
             const pz = Math.min(511, Math.max(0, Math.floor(uz * 512)));
             return { uv: [+ux.toFixed(3), +uz.toFixed(3)], valor: buf[(pz * 512 + px) * 4] };
           })(),
           cobertura: P.nubesCobertura, densidad: P.nubesDensidad, escala: P.nubesEscala,
           elevSol: P.elevacionSol, altura: P.nubesAltura };
};

// ¿La espuma está en la cresta o en el seno? Correlaciona espuma con altura téxel a
// téxel dentro de cada cascada. Positivo = en cresta. Negativo = en seno.
window.__espumaAltura = function () {
  const flotante = sim.cascades[0].disp.texture.type === THREE.FloatType, N = P.resolucion, out = [];
  for (const c of sim.cascades) {
    const bd = flotante ? new Float32Array(N*N*4) : new Uint16Array(N*N*4);
    const bn = flotante ? new Float32Array(N*N*4) : new Uint16Array(N*N*4);
    renderer.readRenderTargetPixels(c.disp, 0, 0, N, N, bd);
    renderer.readRenderTargetPixels(c.norm[c.ping], 0, 0, N, N, bn);
    const v = i => flotante ? i : THREE.DataUtils.fromHalfFloat(i);
    let sh=0, sf=0, n=N*N;
    const H=new Float64Array(n), F=new Float64Array(n);
    for (let i=0;i<n;i++){ H[i]=v(bd[i*4+1]); F[i]=v(bn[i*4+2]); sh+=H[i]; sf+=F[i]; }
    const mh=sh/n, mf=sf/n;
    let cov=0, vh=0, vf=0, altaH=0, altaN=0;
    // Altura media donde hay espuma apreciable, frente a la altura media global.
    const umbral = mf * 3;
    for (let i=0;i<n;i++){
      const dh=H[i]-mh, df=F[i]-mf;
      cov+=dh*df; vh+=dh*dh; vf+=df*df;
      if (F[i]>umbral){ altaH+=H[i]; altaN++; }
    }
    out.push({ L:c.L,
      correlacion: +(cov/Math.sqrt(Math.max(vh*vf,1e-30))).toFixed(3),
      alturaMedia: +mh.toFixed(3),
      alturaDondeHayEspuma: altaN ? +(altaH/altaN).toFixed(3) : null,
      desvAltura: +Math.sqrt(vh/n).toFixed(3),
      fraccionConEspuma: +(altaN/n).toFixed(4) });
  }
  return { deriva: P.derivaEspuma, cascadas: out };
};

window.__jacobiano = function () {
  const out = [];
  const flotante = sim.cascades[0].disp.texture.type === THREE.FloatType;
  for (const c of sim.cascades) {
    const N = P.resolucion;
    const buf = flotante ? new Float32Array(N * N * 4) : new Uint16Array(N * N * 4);
    renderer.readRenderTargetPixels(c.norm[c.ping], 0, 0, N, N, buf);
    let m = 0, mn = 1e9, f86 = 0, f50 = 0, f00 = 0; const n = N * N;
    for (let i = 0; i < n; i++) {
      const J = flotante ? buf[i * 4 + 3] : THREE.DataUtils.fromHalfFloat(buf[i * 4 + 3]);
      m += J; if (J < mn) mn = J;
      if (J < 0.86) f86++; if (J < 0.5) f50++; if (J < 0.0) f00++;
    }
    out.push({ L: c.L, media: +(m / n).toFixed(3), min: +mn.toFixed(3), f086: +(f86 / n).toFixed(4), f050: +(f50 / n).toFixed(4), f000: +(f00 / n).toFixed(4) });
  }
  return out;
};
window.__cielo = function (u, v) {
  const W = skyRT.width, H = skyRT.height;
  const buf = new Uint16Array(4);
  renderer.readRenderTargetPixels(skyRT, Math.floor(u * (W - 1)), Math.floor(v * (H - 1)), 1, 1, buf);
  return { w: W, h: H, rgba: Array.from(buf).map(x => +THREE.DataUtils.fromHalfFloat(x).toFixed(4)) };
};
window.__hs = function () { return hsValue + '|' + (hsDirty ? 'sucio' : 'limpio'); };
// Calibración §4.6: compara la altura CPU (ambos signos de fase) con la GPU
// (bilineal manual sobre disp, con pesos y fundidos como WATER_VERT).
window.__altura = function () {
  const pts = [[0, 0], [20, 5], [-40, -30], [60, -60], [10, -100]];
  const flota = sim.cascades[0].disp.texture.type === THREE.FloatType;
  const N = P.resolucion;
  const disps = sim.cascades.map(c => {
    const buf = flota ? new Float32Array(N * N * 4) : new Uint16Array(N * N * 4);
    renderer.readRenderTargetPixels(c.disp, 0, 0, N, N, buf);
    return { buf, L: c.L };
  });
  const px = i => flota ? i : THREE.DataUtils.fromHalfFloat(i);
  function bilineal(ci, u, v) {
    const { buf, L } = disps[ci];
    let tx = (((u % 1) + 1) % 1) * N - 0.5, ty = (((v % 1) + 1) % 1) * N - 0.5;
    const x0 = ((Math.floor(tx) % N) + N) % N, y0 = ((Math.floor(ty) % N) + N) % N;
    const x1 = (x0 + 1) % N, y1 = (y0 + 1) % N;
    const fx = tx - Math.floor(tx), fy = ty - Math.floor(ty);
    const h = (x, y) => px(buf[(y * N + x) * 4 + 1]);
    return h(x0, y0) * (1 - fx) * (1 - fy) + h(x1, y0) * fx * (1 - fy)
         + h(x0, y1) * (1 - fx) * fy + h(x1, y1) * fx * fy;
  }
  const dcam = (x, z) => Math.hypot(x - camera.position.x, z - camera.position.z);
  const f1 = d => 1 - sstepJS(700, 2600, d), f2 = d => 1 - sstepJS(110, 620, d);
  const pesos = [P.peso0, P.peso1, P.peso2];
  return pts.map(([x, z]) => {
    const d = dcam(x, z), fs = [1, f1(d), f2(d)];
    let g = 0;
    for (let ci = 0; ci < disps.length; ci++)
      g += pesos[ci] * fs[ci] * bilineal(ci, x / disps[ci].L, z / disps[ci].L);
    return { p: [x, z], gpu: +g.toFixed(3), cpuM1: +alturaOleajeCPU(x, z, -1).toFixed(3), cpuP1: +alturaOleajeCPU(x, z, 1).toFixed(3) };
  });
};
window.__flota = function () {
  return { t: +sim.time.toFixed(2), boya: boya.position.toArray().map(v => +v.toFixed(2)), barco: barco.position.toArray().map(v => +v.toFixed(2)) };
};
// Coste de un rehorneado del cielo (ms, con flush para incluir la GPU).
window.__costeCielo = function (n) {
  n = n || 10;
  const t0 = performance.now();
  for (let i = 0; i < n; i++) blit(skyBakeMat, skyRT);
  const b = new Uint16Array(4);
  renderer.readRenderTargetPixels(skyRT, 0, 0, 1, 1, b);
  return +((performance.now() - t0) / n).toFixed(2) + ' ms/rehoneado';
};
// Salto visual por paso de rehorneado: avanza cloudT exactamente 1/12 s y mide
// la diferencia media y máxima por texel en el mapa del cielo (unidades HDR).
window.__pasoNube = function (vel) {
  vel = (vel === undefined) ? 3 : vel;
  const W = skyRT.width, H = skyRT.height;
  const leer = () => { const b = new Uint16Array(W * H * 4); renderer.readRenderTargetPixels(skyRT, 0, 0, W, H, b); return b; };
  const a = leer();
  const cr = P.direccionViento * Math.PI / 180;
  cloudT += (1 / 12) * vel;
  skyPhys.uCloudDrift.value.set(Math.cos(cr) * cloudT * 0.006, Math.sin(cr) * cloudT * 0.006);
  blit(skyBakeMat, skyRT);
  const c = leer();
  let m = 0, mx = 0; const n = W * H;
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) {
    const d = Math.abs(THREE.DataUtils.fromHalfFloat(c[i * 4 + k]) - THREE.DataUtils.fromHalfFloat(a[i * 4 + k]));
    m += d; if (d > mx) mx = d;
  }
  return { vel, media: +(m / (n * 3)).toFixed(5), max: +mx.toFixed(3) };
};
window.__info = function () {
  const c = document.createElement('canvas');
  const gl = c.getContext('webgl2');
  const dbg = gl && gl.getExtension('WEBGL_debug_renderer_info');
  return {
    fps: document.getElementById('hFps').textContent,
    hs: document.getElementById('hHs').textContent,
    res: document.getElementById('hRes').textContent,
    renderer: dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : '?',
    errores: window.__errores.slice()
  };
};
// Auto-aplicación desde el hash: #cfg={"preajuste":"Caribe","camara":[0,14,85]}
try {
  if (location.hash.startsWith('#cfg=')) {
    const cfg = JSON.parse(decodeURIComponent(location.hash.slice(5)));
    window.__apply(cfg);
    if (cfg.resolucion || cfg.cascadas) window.__rebuild({});
  }
} catch (e) { window.__errores.push('cfg del hash: ' + e.message); }
`;

const copia = src.replace(ANCLA, GANCHOS + ANCLA);
fs.writeFileSync(SALIDA, copia);
console.log('copia generada:', SALIDA, copia.length, 'chars');
