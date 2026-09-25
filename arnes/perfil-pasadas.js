// Perfil por pasada (F0 de docs/plan-rendimiento.md). Código de navegador: se evalúa
// dentro del módulo de la copia de prueba (ver perfil-pasadas.mjs), así que ve y puede
// reasignar las funciones del original. El original no se toca.
//
// Dos modos de medida por sección:
//   'query'  EXT_disjoint_timer_query_webgl2 (Chrome con GPU real): tiempo de GPU puro,
//            sin frenar el fotograma. Resultados con unos fotogramas de retraso.
//   'finish' espera a la GPU antes y después (Safari, sin timer query): CPU + GPU de la
//            sección. Frena el fotograma (cada sección espera a la GPU), así que el
//            fps de este modo no vale; vale el reparto. gl.finish() no sirve para esperar:
//            en Safari vuelve sin que la GPU acabe (medido: 17 ms de secciones frente a
//            66 ms de fotograma real). Se limpia un target de 1×1 y se lee un píxel: la
//            lectura no vuelve hasta que la GPU ha hecho todo lo anterior.
// Las secciones no se anidan: si una sección llama a otra envuelta (sim.update usa
// blit), cuenta la de fuera.
(function(){
  const gl = renderer.getContext();
  const ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
  const dbg = gl.getExtension('WEBGL_debug_renderer_info');
  const rtSync = new THREE.WebGLRenderTarget(1, 1);
  renderer.setRenderTarget(rtSync); renderer.setRenderTarget(null);   // crea el framebuffer
  const fbSync = renderer.properties.get(rtSync).__webglFramebuffer;
  const pix = new Uint8Array(4);
  function espera(){
    const fb = gl.getParameter(gl.FRAMEBUFFER_BINDING);
    const tijera = gl.isEnabled(gl.SCISSOR_TEST);
    if (tijera) gl.disable(gl.SCISSOR_TEST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbSync);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pix);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    if (tijera) gl.enable(gl.SCISSOR_TEST);
  }
  const pf = window.__perfil = {
    modo: ext ? 'query' : 'finish',
    gpu: dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
    activo: false,          // medir secciones (si no, solo tiempos de fotograma)
    ms: {}, n: {}, cpuSec: {},   // suma, muestras y parte de CPU por sección
    cuadros: [], cpu: [],   // intervalo entre fotogramas y CPU del cuerpo de frame()
    pendientes: [], dentro: null, tUlt: 0,
  };

  function empieza(nombre){
    if (!pf.activo || pf.dentro) return false;
    pf.dentro = nombre;
    if (pf.modo === 'query'){
      const q = gl.createQuery();
      gl.beginQuery(ext.TIME_ELAPSED_EXT, q);
      pf.pendientes.push([nombre, q]);
    } else { espera(); pf.t0 = performance.now(); }
    return true;
  }
  function acaba(){
    const nombre = pf.dentro; pf.dentro = null;
    if (pf.modo === 'query') gl.endQuery(ext.TIME_ELAPSED_EXT);
    else {
      // Lo que tarda la CPU en volver de la sección (JS + envío de comandos), aparte.
      pf.cpuSec[nombre] = (pf.cpuSec[nombre] || 0) + performance.now() - pf.t0;
      espera(); suma(nombre, performance.now() - pf.t0);
    }
  }
  function suma(nombre, ms){
    pf.ms[nombre] = (pf.ms[nombre] || 0) + ms;
    pf.n[nombre] = (pf.n[nombre] || 0) + 1;
  }
  function recoge(){
    if (pf.modo !== 'query') return;
    const disjunto = gl.getParameter(ext.GPU_DISJOINT_EXT);
    while (pf.pendientes.length){
      const [nombre, q] = pf.pendientes[0];
      if (!gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) break;
      if (!disjunto) suma(nombre, gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6);
      gl.deleteQuery(q); pf.pendientes.shift();
    }
  }
  const envuelve = (fn, nombre) => function(){
    const mio = empieza(typeof nombre === 'function' ? nombre.apply(this, arguments) : nombre);
    try { return fn.apply(this, arguments); } finally { if (mio) acaba(); }
  };

  // Funciones del bucle (declaraciones de función: el binding es reasignable).
  muestreaOlasLocales  = envuelve(muestreaOlasLocales, 'lectura olas');
  actualizaSombraBarco = envuelve(actualizaSombraBarco, 'sombra barco');
  pasoSimLocal         = envuelve(pasoSimLocal, 'sim local');
  depositaImpactos     = envuelve(depositaImpactos, 'impactos');
  actualizaEntorno     = envuelve(actualizaEntorno, 'entorno');
  pintaReflejo         = envuelve(pintaReflejo, 'reflejo');
  // Los blit sueltos de frame(): bandas de cielo y sombra de nubes.
  blit = envuelve(blit, m => m === skyBakeMat ? 'cielo (bandas)' : m === sombraMat ? 'sombra nubes' : 'otros blit');
  // Pasadas del composer: escena (incluye resolver el MSAA), bloom y salida.
  const [pEscena, pBloom, pSalida] = composer.passes;
  pEscena.render = envuelve(pEscena.render, 'escena');
  pBloom.render  = envuelve(pBloom.render, 'bloom');
  pSalida.render = envuelve(pSalida.render, 'salida');

  // CPU por función (sin esperar a la GPU): qué parte del JavaScript de frame() pesa.
  // Tiempo inclusivo; si una llama a otra de la lista, las dos lo cuentan.
  pf.cpuActivo = false; pf.cpuMs = {}; pf.cpuN = {};
  const crono = (fn, nombre) => function(){
    if (!pf.cpuActivo) return fn.apply(this, arguments);
    const t = performance.now();
    try { return fn.apply(this, arguments); }
    finally { pf.cpuMs[nombre] = (pf.cpuMs[nombre] || 0) + performance.now() - t; pf.cpuN[nombre] = (pf.cpuN[nombre] || 0) + 1; }
  };
  syncUniforms         = crono(syncUniforms, 'syncUniforms');
  estimateHs           = crono(estimateHs, 'estimateHs');
  muestreaOlasLocales  = crono(muestreaOlasLocales, 'lectura olas');
  actualizaBarco       = crono(actualizaBarco, 'actualizaBarco');
  actualizaBoya        = crono(actualizaBoya, 'actualizaBoya');
  actualizaGotas       = crono(actualizaGotas, 'actualizaGotas');
  actualizaSombraBarco = crono(actualizaSombraBarco, 'sombra barco');
  muestreaAltura       = crono(muestreaAltura, 'muestreaAltura');
  pasoSimLocal         = crono(pasoSimLocal, 'sim local');
  depositaImpactos     = crono(depositaImpactos, 'impactos');
  actualizaEntorno     = crono(actualizaEntorno, 'entorno');
  pintaReflejo         = crono(pintaReflejo, 'reflejo');
  controlResolucion    = crono(controlResolucion, 'controlResolucion');
  controls.update      = crono(controls.update.bind(controls), 'controls.update');
  composer.render      = crono(composer.render.bind(composer), 'composer.render');

  let simEnvuelto = null;
  const frameOrig = frame;
  frame = function(){
    const t = performance.now();
    if (pf.tUlt) pf.cuadros.push(t - pf.tUlt);
    pf.tUlt = t;
    // sim se rehace al cambiar resolución o cascadas: volver a envolver su update.
    if (sim !== simEnvuelto){ sim.update = crono(envuelve(sim.update.bind(sim), 'fft'), 'fft'); simEnvuelto = sim; }
    recoge();
    if (pf.activo && pf.modo === 'finish'){ espera(); }
    renderer.info.autoReset = false; renderer.info.reset();
    const c0 = performance.now();
    frameOrig();
    pf.llamadas = renderer.info.render.calls; pf.triangulos = renderer.info.render.triangles;
    if (pf.activo && pf.modo === 'finish'){ espera(); suma('TOTAL fotograma', performance.now() - c0); }
    pf.cpu.push(performance.now() - c0);
  };

  // Nivel de resolución fijo (NIVELES_RES): sin esto la resolución dinámica lo mueve
  // mientras se mide.
  pf.fijaNivel = (k) => { controlResolucion = () => {}; resDin.nivel = k; ajustaTamano(); };
  pf.reinicia = (activo) => {
    pf.activo = activo; pf.ms = {}; pf.n = {}; pf.cpuSec = {}; pf.cpuMs = {}; pf.cpuN = {}; pf.cuadros = []; pf.cpu = []; pf.tUlt = 0;
  };
  const pct = (a, p) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))] : 0; };
  pf.informe = () => {
    recoge();
    const cuadros = pf.cuadros.length || 1;
    const secciones = {};
    for (const k of Object.keys(pf.ms).sort((a, b) => pf.ms[b] - pf.ms[a]))
      // ms por fotograma (promedio sobre todos los fotogramas, se ejecute o no la
      // sección en cada uno) y ms por vez que se ejecuta.
      secciones[k] = { porFotograma: +(pf.ms[k] / cuadros).toFixed(2), porVez: +(pf.ms[k] / pf.n[k]).toFixed(2), veces: pf.n[k],
                       cpuPorVez: pf.cpuSec[k] !== undefined ? +(pf.cpuSec[k] / pf.n[k]).toFixed(2) : undefined };
    return {
      modo: pf.modo, gpu: pf.gpu, perfilando: pf.activo,
      buffer: renderer.getDrawingBufferSize(new THREE.Vector2()).toArray().join('×'),
      nivelRes: resDin.nivel, fotogramas: pf.cuadros.length,
      intervalo: { p50: +pct(pf.cuadros, 0.5).toFixed(1), p95: +pct(pf.cuadros, 0.95).toFixed(1), max: +pct(pf.cuadros, 1).toFixed(1) },
      cpuFrame: { p50: +pct(pf.cpu, 0.5).toFixed(1), p95: +pct(pf.cpu, 0.95).toFixed(1) },
      llamadas: pf.llamadas, triangulos: pf.triangulos,
      secciones,
      cpu: Object.fromEntries(Object.keys(pf.cpuMs).sort((a, b) => pf.cpuMs[b] - pf.cpuMs[a])
        .map(k => [k, { porFotograma: +(pf.cpuMs[k] / cuadros).toFixed(2), veces: pf.cpuN[k] }])),
    };
  };
})();
