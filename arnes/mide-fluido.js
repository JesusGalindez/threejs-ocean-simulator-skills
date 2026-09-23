window.__leeSim = () => {
  const N = SIM_N;
  if (!window.__rtLee){ window.__rtLee = new THREE.WebGLRenderTarget(N, N, { type: THREE.FloatType, format: THREE.RGBAFormat, depthBuffer: false });
    window.__matLee = new THREE.ShaderMaterial({ vertexShader: QUAD_VERT, fragmentShader: COPY_FRAG, uniforms: { uSrc: { value: null } } }); }
  __matLee.uniforms.uSrc.value = simLocal.q[simLocal.iq].texture; blit(__matLee, __rtLee);
  const b = new Float32Array(N*N*4); renderer.readRenderTargetPixels(__rtLee, 0, 0, N, N, b);
  const e = new Uint16Array(N*N*4); renderer.readRenderTargetPixels(simLocal.esp[simLocal.ie], 0, 0, N, N, e);
  const h = new Float32Array(N*N), f = new Float32Array(N*N);
  for (let i = 0; i < N*N; i++){ h[i] = b[i*4]; f[i] = THREE.DataUtils.fromHalfFloat(e[i*4]); }
  return { h, f };
};
window.__xz2ij = (x, z) => [Math.round((x - simLocal.oi*SIM_DX) / SIM_DX - 0.5), Math.round((z - simLocal.oj*SIM_DX) / SIM_DX - 0.5)];
window.__reinicia = () => { controls.target.set(0, 0, -30); simLocal.iniciada = false; simLocal.boyaIni = false; pasoSimLocal(0); };
// Las pruebas físicas se calibraron con la lancha; la velocidad que ve la simulación
// es la del estado del barco, que aquí sigue a P.velBarco.
ponBarco('lancha');
window.__ponBarco = (x, z, hx, hz) => {
  estadoBarco.vel = P.velBarco;
  barco.position.set(x, 0, z); barco.rotation.set(0, Math.atan2(hx, hz), 0); barco.updateMatrixWorld(true);
  barco.userData.hPrev = 0;   // sin hundimiento dinámico: el barco de la prueba va a y = 0
  waterUniforms.uBarcoInv.value.copy(barco.matrixWorld).invert();
};
window.__estela = (V, dtPaso, T) => {
  P.velBarco = V; boya.position.set(900, 0, 900); boya.userData.hAgua = 0;
  __ponBarco(-45, -30, 1, 0); __reinicia();
  let t = 0, x = -45;
  while (t < T - 1e-9){ x += V * dtPaso; __ponBarco(x, -30, 1, 0); pasoSimLocal(dtPaso); t += dtPaso; }
  const { h, f } = __leeSim(); const N = SIM_N, dx = SIM_DX;
  const [ib, jb] = __xz2ij(x, -30);
  let hmax = 0; for (let i = 0; i < N*N; i++) hmax = Math.max(hmax, Math.abs(h[i]));
  const filas = [];
  for (const s of [10, 15, 20, 30, 40]){
    const i = ib - Math.round(s / dx); if (i < 0) continue;
    let sm = 0; for (let dj = -100; dj <= 100; dj++){ const j = jb + dj; if (j>=0 && j<N) sm = Math.max(sm, Math.abs(h[j*N+i])); }
    let lat = 0, latMax = 0, vm = 0;
    for (let dj = 1; dj < 110; dj++) for (const sg of [1,-1]){ const j = jb + sg*dj; if (j<0||j>=N) continue;
      const v = Math.abs(h[j*N+i]); if (v > 0.15*sm) lat = Math.max(lat, dj*dx); if (v > vm){ vm = v; latMax = dj*dx; } }
    filas.push({ s, envolvente: +(Math.atan2(lat, s)*180/Math.PI).toFixed(1), maximo: +(Math.atan2(latMax, s)*180/Math.PI).toFixed(1) });
  }
  // Crestas por la derrota: longitud de onda transversal.
  const cr = []; for (let s = 4; s < 60; s += dx){ const i = ib - Math.round(s/dx); if (i < 1) break;
    const v = h[jb*N+i], a = h[jb*N+i+1], b2 = h[jb*N+i-1]; if (v > a && v > b2 && v > 0.02*hmax) cr.push(+s.toFixed(1)); }
  const sep = cr.slice(1).map((c, k) => +(c - cr[k]).toFixed(1));
  let aire = 0; for (let i = 0; i < N*N; i++) aire += f[i];
  return { V, Fr: +(V/Math.sqrt(9.81*5.5)).toFixed(2), hmax: +hmax.toFixed(3), angulos: filas, crestasDerrota: cr.slice(0,6), separacion: sep.slice(0,5),
           lambdaKelvin: +(2*Math.PI*V*V/9.81).toFixed(1), aireTotal: +(aire*dx*dx).toFixed(1) };
};
window.__caida = (dtPaso) => {
  P.velBarco = 0; __ponBarco(900, 900, 1, 0);
  const bx = 0, bz = -30; boya.userData.hAgua = 0; boya.position.set(bx, 1.5, bz); __reinicia();
  const res = []; let t = 0; const tiempos = [1, 2, 3, 4];
  while (t < 4.0001){
    boya.position.set(bx, Math.max(0.0, 1.5 - (t / 0.15) * 1.5), bz); pasoSimLocal(dtPaso); t += dtPaso;
    if (tiempos.length && t >= tiempos[0] - 1e-6){
      const tt = tiempos.shift(); const { h } = __leeSim(); const [ic, jc] = __xz2ij(bx, bz); const dx = SIM_DX;
      let hm = 0; const prof = []; for (let r = 1.5; r < 40; r += dx){ const v = h[jc*SIM_N + ic + Math.round(r/dx)]; prof.push([r, v]); hm = Math.max(hm, Math.abs(v)); }
      const crestas = []; for (let k = 1; k < prof.length-1; k++){ const v = prof[k][1]; if (v > prof[k-1][1] && v > prof[k+1][1] && v > 0.08*hm) crestas.push(+prof[k][0].toFixed(1)); }
      res.push({ t: tt, hmax: +hm.toFixed(4), crestas });
    }
  }
  return res;
};
window.__kelvin = (V, T) => {
  P.velBarco = V; boya.position.set(900, 0, 900); boya.userData.hAgua = 0;
  const x0 = -58; __ponBarco(x0, -30, 1, 0); __reinicia();
  // Arranque progresivo (5 s) para no emitir un anillo transitorio de arranque.
  let t = 0, x = x0; const dt = 1/60;
  while (t < T){ const v = V * Math.min(t / 5, 1); x += v * dt; __ponBarco(x, -30, 1, 0); pasoSimLocal(dt); t += dt; }
  const { h } = __leeSim(); const N = SIM_N, dx = SIM_DX; const [ib, jb] = __xz2ij(x, -30);
  // Energía h² por sector angular, en un anillo de 12 a 35 m detrás del barco.
  const bins = new Float64Array(46);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++){
    const s = (ib - i) * dx, l = Math.abs(j - jb) * dx; const r = Math.hypot(s, l);
    if (s <= 0 || r < 12 || r > 35) continue;
    const a = Math.atan2(l, s) * 180 / Math.PI; if (a >= 45) continue;
    bins[Math.floor(a)] += h[j*N+i] * h[j*N+i] / Math.max(l, dx);   // /l: normaliza el área del sector
  }
  let bm = 0, am = 0; for (let a = 2; a < 45; a++) if (bins[a] > bm){ bm = bins[a]; am = a; }
  let env = 0; for (let a = 44; a >= 0; a--) if (bins[a] > 0.1 * bm){ env = a + 1; break; }
  return { V, Fr: +(V/Math.sqrt(9.81*5.5)).toFixed(2), anguloMaximo: am + 0.5, envolvente10: env,
           perfilAngular: Array.from(bins).slice(0, 36).map(v => +(v / bm).toFixed(2)) };
};
window.__olaA20 = (V) => {
  const r = window.__kelvin(V, 16);
  const { h } = __leeSim(); const N = SIM_N, dx = SIM_DX;
  const bx = barco.position.x; const [ib, jb] = __xz2ij(bx, -30);
  const i = ib - Math.round(20 / dx); let mx = 0, mn = 0;
  for (let dj = 4; dj < 60; dj++) for (const sg of [1,-1]){ const v = h[(jb+sg*dj)*N+i]; mx = Math.max(mx, v); mn = Math.min(mn, v); }
  return { V, calado: +simComun.uCaladoBarco.value.toFixed(3), olaA20m_crestaValle: +(mx - mn).toFixed(3), anguloMaximo: r.anguloMaximo };
};
window.__leeRT = (rt, n) => {
  if (!window.__rtL || window.__rtL.width !== n){ window.__rtL = new THREE.WebGLRenderTarget(n, n, { type: THREE.FloatType, format: THREE.RGBAFormat, depthBuffer: false });
    window.__matL = new THREE.ShaderMaterial({ vertexShader: QUAD_VERT, fragmentShader: COPY_FRAG, uniforms: { uSrc: { value: null } } }); }
  __matL.uniforms.uSrc.value = rt.texture; blit(__matL, __rtL);
  const b = new Float32Array(n*n*4); renderer.readRenderTargetPixels(__rtL, 0, 0, n, n, b); return b;
};
window.__remolino = () => {
  P.velBarco = 0; __ponBarco(900, 900, 1, 0);
  boya.userData.hAgua = 0; boya.position.set(5, 0, -30); __reinicia();
  const dt = 1/30, R = 5, w = 2 / R; let t = 0; const res = [];
  const mide = (et) => {
    const c = __leeRT(simLocal.corr[simLocal.ic], SIM_NC), r = __leeRT(simLocal.rot, SIM_NC);
    let vmax = 0, wmax = 0, area = 0; const dx = SIM_L / SIM_NC;
    for (let i = 0; i < SIM_NC*SIM_NC; i++){ vmax = Math.max(vmax, Math.hypot(c[i*4], c[i*4+1])); const ww = Math.abs(r[i*4]); wmax = Math.max(wmax, ww); if (ww > 0.2) area += dx*dx; }
    res.push({ t: et, velMax: +vmax.toFixed(2), vorticidadMax: +wmax.toFixed(2), areaVorticidad02: +area.toFixed(0) });
  };
  while (t < 6){ boya.position.set(R*Math.cos(w*t), 0, -30 + R*Math.sin(w*t)); pasoSimLocal(dt); t += dt; }
  mide('fin arrastre');
  for (const s of [2, 5, 10]){ while (t < 6 + s){ pasoSimLocal(dt); t += dt; } mide('+' + s + ' s'); }
  return res;
};
window.__espumaCresta = () => {
  const r = window.__caida(1/30);
  const { h, f } = __leeSim(); const [ic, jc] = __xz2ij(0, -30); const N = SIM_N, dx = SIM_DX;
  let sh=0,sf=0,shh=0,sff=0,shf=0,n=0;
  for (let j=0;j<N;j++) for (let i=0;i<N;i++){ const rr = Math.hypot(i-ic, j-jc)*dx; if (rr < 3 || rr > 15) continue;
    const a=h[j*N+i], b=f[j*N+i]; sh+=a; sf+=b; shh+=a*a; sff+=b*b; shf+=a*b; n++; }
  const cov = shf/n - sh/n*sf/n, vh = shh/n-(sh/n)**2, vf = sff/n-(sf/n)**2;
  return { crestas: r[r.length-1], correlacionEspumaAltura: +(cov/Math.sqrt(Math.max(vh*vf,1e-30))).toFixed(3) };
};
window.__faseEspuma = (signoTest) => {
  window.__kelvin(7, 16);
  __ponBarco(900, 900, 1, 0);
  for (const rt of simLocal.esp){ renderer.setRenderTarget(rt); renderer.setClearColor(new THREE.Color(1, 1, 1), 1); renderer.clear(); }
  for (const rt of simLocal.corr){ renderer.setRenderTarget(rt); renderer.setClearColor(0, 1); renderer.clear(); }
  renderer.setRenderTarget(null); renderer.setClearColor(0x000000, 1);
  const T = 2 * Math.PI / Math.sqrt(9.81 * 2 * Math.PI / 31.4);   // periodo de λ = 31 m
  let t = 0; while (t < T / 2){ pasoSimLocal(1/30); t += 1/30; }
  const { h, f } = __leeSim(); const N = SIM_N;
  let sh=0,sf=0,shh=0,sff=0,shf=0,n=0;
  for (let j=40;j<N-40;j++) for (let i=40;i<N-40;i++){ const a=h[j*N+i], b=f[j*N+i]; if (Math.abs(a) < 0.005) continue;
    sh+=a; sf+=b; shh+=a*a; sff+=b*b; shf+=a*b; n++; }
  const cov = shf/n - sh/n*sf/n, vh = shh/n-(sh/n)**2, vf = sff/n-(sf/n)**2;
  let fmin = 9, fmax = 0; for (let i = 0; i < N*N; i++){ if (h[i] !== 0){ fmin = Math.min(fmin, f[i]); fmax = Math.max(fmax, f[i]); } }
  return { medioPeriodo_s: +(T/2).toFixed(2), puntos: n, correlacion: +(cov/Math.sqrt(vh*vf)).toFixed(3), espumaMin: +fmin.toFixed(3), espumaMax: +fmax.toFixed(3) };
};
