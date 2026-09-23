// Validación numérica previa OBLIGATORIA (§4.1): integra Elfouhaily sobre la misma
// rejilla discreta que usa estimateHs y compara Hs contra la tabla §1 y 0.021·V².
const G = 9.81, KM = 363.0, CM = 0.23;

function elfouhaily(V, om, kx, kz, wx, wz) {
  const kk = kx * kx + kz * kz;
  if (kk < 1e-12) return 0;
  const k = Math.sqrt(kk);
  const U = Math.max(V, 0.5);
  const Cd = (0.8 + 0.065 * U) * 1e-3;
  const us = U * Math.sqrt(Cd);
  const kp = G * om * om / (U * U);
  const cp = U / om;
  const c = Math.sqrt(G / k * (1 + kk / (KM * KM)));
  // B_l
  const gam = om < 1 ? 1.7 : 1.7 + 6 * Math.log10(om);
  const sig = 0.08 * (1 + 4 / (om * om * om));
  const sq = Math.sqrt(k / kp);
  const Jp = Math.pow(gam, Math.exp(-((sq - 1) * (sq - 1)) / (2 * sig * sig)));
  const Fp = Math.exp(-1.25 * Math.pow(kp / k, 2)) * Jp * Math.exp(-om / Math.sqrt(10) * (sq - 1));
  const ap = 0.006 * Math.sqrt(om);
  const Bl = 0.5 * ap * (cp / c) * Fp;
  // B_h
  const am = 0.01 * (1 + 3 * Math.log(Math.max(us / CM, 1e-3)));
  // B_h fuera de su rango (k << kp) diverge como k^-3.5 al integrarla: por debajo
  // del pico no hay generación capilar; se corta igual que B_l (factor L_PM).
  const Bh = 0.5 * am * (CM / c) * Jp * Math.exp(-0.25 * Math.pow(k / KM - 1, 2))
           * Math.exp(-1.25 * Math.pow(kp / k, 2));
  const S = (Bl + Bh) / (kk * kk); // B/k^4, espectro omnidireccional de elevación
  // Direccionalidad: SOLO la artística del proyecto (igual que shader y JS).
  // (La Δ del artículo se evaluó y se descartó: es lo validado y conserva controles.)
  let s = S;
  // Mismos ajustes del proyecto: corte capilar + direccionalidad artística.
  s *= Math.exp(-kk * SUP * SUP);
  const dx = kx / k, dz = kz / k;
  const d = dx * wx + dz * wz;
  s *= Math.pow(Math.abs(d), ALIGN);
  if (d < 0) s *= BACK;
  return s;
}
const SUP = 0.03, ALIGN = 4, BACK = 0.1;

// Misma rejilla que estimateHs: N=256, bandas de las cascadas por defecto.
function hsElfouhaily(V, om) {
  const N = 256, wx = 1, wz = 0;
  const bandas = [
    { L: 1200, kmin: 0, kmax: 2 * Math.PI / 50 },
    { L: 180, kmin: 2 * Math.PI / 50, kmax: 2 * Math.PI / 3.2 },
    { L: 30, kmin: 2 * Math.PI / 3.2, kmax: 1e6 },
  ];
  let v = 0;
  for (const b of bandas) {
    const dk = 2 * Math.PI / b.L;
    for (let iy = 1; iy < N; iy++) {
      const kz = (iy - N / 2) * dk;
      for (let ix = 1; ix < N; ix++) {
        const kx = (ix - N / 2) * dk;
        const k = Math.hypot(kx, kz);
        if (k < b.kmin || k > b.kmax) continue;
        v += elfouhaily(V, om, kx, kz, wx, wz);
      }
    }
    // v se acumula por banda; dk difiere: pondero aquí
    // (reordeno: multiplico al final por banda — lo hago por separado abajo)
  }
  // Rehago por banda con su dk (el bucle de arriba mezcló dk; lo separo bien):
  v = 0;
  for (const b of bandas) {
    const dk = 2 * Math.PI / b.L;
    let s = 0;
    for (let iy = 1; iy < N; iy++) {
      const kz = (iy - N / 2) * dk;
      for (let ix = 1; ix < N; ix++) {
        const kx = (ix - N / 2) * dk;
        const k = Math.hypot(kx, kz);
        if (k < b.kmin || k > b.kmax) continue;
        s += elfouhaily(V, om, kx, kz, wx, wz);
      }
    }
    v += s * dk * dk;
  }
  return 4 * Math.sqrt(v);
}

console.log('V | Elfouhaily Ω=0.84 | tabla §1 | 0.021·V²');
for (const V of [8, 12, 20, 30]) {
  const hs = hsElfouhaily(V, 0.84);
  console.log(`${V} | ${hs.toFixed(2)} | ${{ 8: 1.00, 12: 2.24, 20: 6.17, 30: 13.94 }[V]} | ${(0.021 * V * V).toFixed(2)}`);
}
console.log('misma V=12 con Ω=2 y Ω=5 (mar joven):',
  hsElfouhaily(12, 2).toFixed(2), hsElfouhaily(12, 5).toFixed(2));
