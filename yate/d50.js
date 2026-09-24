// Yate De Antonio D50 Coupé, geometría procedural para three.js (r160).
//
// Ejes: +X proa, +Y arriba, +Z estribor; y = 0 es la flotación de diseño; 1 unidad = 1 m.
// Medidas de la ficha: eslora 14,9 m, manga 4,4 m, calado 0,7 m. Alturas y posiciones
// medidas sobre el perfil de referencias/d50-3.png (48,5 px/m, quilla en y = -0,5); las fotos
// del fabricante no se publican en el repo (yate/referencias/ está en .gitignore).
//
// Uso: const yate = crearYateD50({ colorCasco: '#f1f0ec' }); escena.add(yate);
//      en el bucle: yate.userData.actualiza(tiempoEnSegundos)  (ondea la bandera)
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const clamp01 = v => Math.min(1, Math.max(0, v));
const ss = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;

/* ===================== Plano de formas ===================== */
// s: 0 espejo de popa .. 1 roda (en la flotación). La roda se inclina hacia proa arriba.
const X_ESPEJO = -5.72, X_RODA = 7.19, LANZAMIENTO_RODA = 0.26;
const xBase = s => X_ESPEJO + s * (X_RODA - X_ESPEJO);
const sDeX = x => clamp01((x - X_ESPEJO) / (X_RODA - X_ESPEJO));

// Quilla: fondo en V casi recto, el pie de roda sube en los últimos 3 m.
const quillaY = s => -0.48 - 0.04 * ss(0, 0.3, s) + 0.5 * Math.pow(ss(0.74, 1, s), 1.3);
// Pantoque (arista del fondo de planeo): casi en la flotación, sube hacia la roda.
const pantoqueY = s => -0.04 + 0.95 * Math.pow(ss(0.5, 1, s), 1.8);
const pantoqueZ = s => 1.98 * (s < 0.5 ? 1 : Math.pow(1 - ((s - 0.5) / 0.5) ** 2, 0.75));
// Regala: manga máxima 2,2 m casi hasta la timonera; proa llena que se afina al final.
const regalaZ = s => lerp(2.12, 2.2, ss(0, 0.08, s)) *
  (s < 0.55 ? 1 : Math.pow(Math.max(0, 1 - ((s - 0.55) / 0.45) ** 2.2), 0.62));
// Altura de la regala por tramos: popa baja, bañera, costado de la timonera, proa alta.
function regalaY(x) {
  return 1.40 + 0.26 * ss(-5.72, -4.3, x) + 0.39 * ss(-0.6, 0.0, x)
    + 0.25 * ss(1.5, 2.1, x) + 0.06 * ss(3.2, 7.45, x);
}
const lanzamiento = (s, y) => LANZAMIENTO_RODA * ss(0.84, 1, s) * clamp01(y / 2.36);
// Abombado suave del costado y del fondo (0 en las aristas).
const abombado = (f, zP) => 0.035 * Math.sin(Math.PI * f) * Math.min(1, zP / 0.6);

// Semimanga exterior del casco a la altura y: costado sobre el pantoque, fondo en V debajo.
function costadoZ(x, y) {
  const s = sDeX(x), yS = regalaY(xBase(s)), yC = pantoqueY(s), zC = pantoqueZ(s);
  if (y < yC) return zC * clamp01((y - quillaY(s)) / Math.max(1e-3, yC - quillaY(s)));
  const f = clamp01((yS - y) / Math.max(1e-3, yS - yC));
  return lerp(regalaZ(s), zC, f) + abombado(f, zC);
}
const anchoInterior = (x, y) => Math.max(0.05, costadoZ(x, y) - 0.08);

// Niveles de cubierta interiores (por detrás de la proa, que va a ras de regala).
const X_BANERA = -3.9, X_TIMONERA = -0.3, X_PROA = 2.1;
const Y_MOTORES = 1.40, Y_BANERA = 0.95, Y_PASILLO = 1.55;
const cubiertaY = x => x < X_BANERA ? Y_MOTORES : x < X_TIMONERA ? Y_BANERA : Y_PASILLO;
// Cubierta inferior: comedor en U a media eslora, vestíbulo con baño y camarote de armador a proa.
const Y_COMEDOR = -0.2, Y_VESTIBULO = -0.1, Y_ARMADOR = 0.25;
const X_COMEDOR = -1.5, X_VESTIBULO = 0.9, X_ARMADOR = 3.3, X_PROA_INT = 6.2;
// Escalera central: baja hacia proa desde la timonera hasta el vestíbulo.
const ESCALERA = { x0: 0.95, x1: 2.08, z0: -0.35, z1: 0.35 };
// Cuatro fuerabordas en línea bajo el solárium de popa.
const MOTORES_Z = [-1.2, -0.4, 0.4, 1.2];

/* ===================== Utilidades de geometría ===================== */
// Malla a partir de filas de puntos (todas del mismo largo). uv: columna, fila.
function malla(filas, invertir = false) {
  const n = filas[0].length, m = filas.length;
  const pos = [], uv = [], idx = [];
  filas.forEach((f, i) => f.forEach((p, j) => { pos.push(p.x, p.y, p.z); uv.push(j / (n - 1), i / (m - 1)); }));
  for (let i = 0; i < m - 1; i++) for (let j = 0; j < n - 1; j++) {
    const a = i * n + j, b = a + 1, c = a + n, d = c + 1;
    if (invertir) idx.push(a, b, c, b, d, c); else idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
const V = (x, y, z) => new THREE.Vector3(x, y, z);

// Polígono horizontal (puntos {x, z}) a la altura y; fy(x) permite inclinarlo.
function plano(puntos, y, huecos = [], fy = null) {
  const forma = new THREE.Shape(puntos.map(p => new THREE.Vector2(p.x, -p.z)));
  for (const h of huecos) forma.holes.push(new THREE.Path(h.map(p => new THREE.Vector2(p.x, -p.z))));
  const g = new THREE.ShapeGeometry(forma);
  g.rotateX(-Math.PI / 2);
  const pa = g.attributes.position;
  for (let i = 0; i < pa.count; i++) pa.setY(i, fy ? fy(pa.getX(i)) : y);
  g.computeVertexNormals();
  return g;
}

// Contorno de un tramo de cubierta interior [x0, x1] a la altura y.
function contornoCubierta(x0, x1, y, n = 24) {
  const bab = [], est = [];
  for (let i = 0; i <= n; i++) {
    const x = lerp(x0, x1, i / n), w = anchoInterior(x, y);
    bab.push({ x, z: -w }); est.push({ x, z: w });
  }
  return bab.concat(est.reverse());
}

// Extrusión vertical de un contorno {x, z} con bordes redondeados (cojines, tapas).
function losa(puntos, y0, alto, bisel = 0) {
  const forma = new THREE.Shape(puntos.map(p => new THREE.Vector2(p.x, -p.z)));
  const g = new THREE.ExtrudeGeometry(forma, {
    depth: Math.max(0.001, alto - 2 * bisel), bevelEnabled: bisel > 0,
    bevelThickness: bisel, bevelSize: bisel, bevelSegments: 3, curveSegments: 10,
  });
  g.rotateX(-Math.PI / 2);
  g.translate(0, y0 + bisel, 0);
  return g;
}

// Rectángulo redondeado en planta, más estrecho a proa si wProa < wPopa.
function rectRedondeado(x0, x1, wPopa, wProa, rPopa, rProa, pasos = 6) {
  const pts = [];
  const esquina = (cx, cz, r, a0) => {
    for (let k = 0; k <= pasos; k++) {
      const a = a0 + (k / pasos) * Math.PI / 2;
      pts.push({ x: cx + r * Math.cos(a), z: cz + r * Math.sin(a) });
    }
  };
  esquina(x1 - rProa, wProa - rProa, rProa, 0);
  esquina(x0 + rPopa, wPopa - rPopa, rPopa, Math.PI / 2);
  esquina(x0 + rPopa, -wPopa + rPopa, rPopa, Math.PI);
  esquina(x1 - rProa, -wProa + rProa, rProa, 1.5 * Math.PI);
  return pts;
}

// Barra de sección rectangular entre dos puntos.
function barra(a, b, ancho, fondo, mat) {
  const d = new THREE.Vector3().subVectors(b, a);
  const m = new THREE.Mesh(new THREE.BoxGeometry(ancho, d.length(), fondo), mat);
  m.position.copy(a).addScaledVector(d, 0.5);
  m.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize());
  return m;
}
function caja(mat, x0, x1, y0, y1, z0, z1, r = 0) {
  const g = r > 0
    ? new RoundedBoxGeometry(x1 - x0, y1 - y0, z1 - z0, 3, r)
    : new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0);
  const m = new THREE.Mesh(g, mat);
  m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  return m;
}

// Parche que se adapta al costado (ventanas del casco, logotipos, rejillas).
function parcheCostado(x0, x1, y0, y1, lado, mat, separa = 0.006) {
  const filas = [];
  for (let i = 0; i <= 3; i++) {
    const y = lerp(y0, y1, i / 3), fila = [];
    for (let j = 0; j <= 16; j++) {
      const x = lerp(lado > 0 ? x0 : x1, lado > 0 ? x1 : x0, j / 16);
      fila.push(V(x + lanzamiento(sDeX(x), y), y, lado * (costadoZ(x, y) + separa)));
    }
    filas.push(fila);
  }
  return new THREE.Mesh(malla(filas, lado < 0), mat);
}

/* ===================== Texturas de lienzo ===================== */
function lienzo(ancho, alto, dibuja) {
  const c = document.createElement('canvas');
  c.width = ancho; c.height = alto;
  dibuja(c.getContext('2d'), ancho, alto);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function texturaTeca() {
  // Tablas a lo largo del barco (u = x): juntas horizontales en la textura.
  const t = lienzo(512, 512, (ctx, S) => {
    ctx.fillStyle = '#c29250'; ctx.fillRect(0, 0, S, S);
    const tabla = 42;
    let fila = 0;
    for (let y = 0; y < S; y += tabla, fila++) {
      const tono = 0.9 + 0.2 * ((fila * 37) % 11) / 11;
      ctx.fillStyle = `rgba(${Math.round(200 * tono)},${Math.round(150 * tono)},${Math.round(88 * tono)},0.55)`;
      ctx.fillRect(0, y, S, tabla);
      ctx.fillStyle = 'rgba(40,28,16,0.85)'; ctx.fillRect(0, y, S, 3);   // junta calafateada negra
      for (const jx of [60 + (fila * 173) % 300, 330 + (fila * 97) % 150]) ctx.fillRect(jx, y, 3, tabla);
    }
    for (let i = 0; i < 1400; i++) {
      const y = Math.random() * S, x = Math.random() * S, l = 30 + Math.random() * 160;
      ctx.strokeStyle = Math.random() > 0.5 ? `rgba(90,58,26,${0.05 + Math.random() * 0.1})`
        : `rgba(255,228,180,${0.04 + Math.random() * 0.08})`;
      ctx.lineWidth = 0.6 + Math.random();
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + l, y + (Math.random() - 0.5) * 2); ctx.stroke();
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(0.55, 1.4);            // 1 m de cubierta = 0,55 × 1,4 baldosas (tablas de ~6 cm)
  return t;
}

// Roble claro de los interiores: veta continua, sin juntas.
function texturaRoble() {
  const t = lienzo(512, 512, (ctx, S) => {
    ctx.fillStyle = '#c8a27a'; ctx.fillRect(0, 0, S, S);
    for (let i = 0; i < 2200; i++) {
      const y = Math.random() * S, x = Math.random() * S, l = 60 + Math.random() * 260;
      ctx.strokeStyle = Math.random() > 0.45 ? `rgba(120,82,48,${0.04 + Math.random() * 0.08})`
        : `rgba(255,236,205,${0.04 + Math.random() * 0.07})`;
      ctx.lineWidth = 0.5 + Math.random() * 1.2;
      ctx.beginPath(); ctx.moveTo(x, y);
      ctx.bezierCurveTo(x + l * 0.3, y + (Math.random() - 0.5) * 6, x + l * 0.7, y + (Math.random() - 0.5) * 6, x + l, y);
      ctx.stroke();
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(0.6, 0.6);
  return t;
}

function texturaSolar() {
  const t = lienzo(256, 256, (ctx, S) => {
    ctx.fillStyle = '#0b1320'; ctx.fillRect(0, 0, S, S);
    ctx.strokeStyle = 'rgba(150,170,200,0.35)'; ctx.lineWidth = 2;
    for (let i = 0; i <= S; i += 32) {
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, S); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(S, i); ctx.stroke();
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(1.6, 1.6);
  return t;
}

function texturaTexto(texto, anchoPx, altoPx, tamFuente) {
  return lienzo(anchoPx, altoPx, (ctx, W, H) => {
    ctx.fillStyle = '#0c0d0f'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#e9e9e6';
    ctx.font = `300 ${tamFuente}px "Helvetica Neue", Helvetica, Arial, sans-serif`;
    ctx.textBaseline = 'middle';
    ctx.fillText(texto, W * 0.04, H * 0.54);
  });
}

function texturaRejilla() {
  return lienzo(128, 64, (ctx, W, H) => {
    ctx.fillStyle = '#101214'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#3a3e42';
    for (let x = 6; x < W; x += 9) ctx.fillRect(x, 5, 3, H - 10);
  });
}

function texturaBandera() {
  return lienzo(96, 64, (ctx, W, H) => {
    ctx.fillStyle = '#c60b1e'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#ffc400'; ctx.fillRect(0, H / 4, W, H / 2);
  });
}

/* ===================== Materiales ===================== */
function crearMateriales(colorCasco) {
  const casco = new THREE.MeshPhysicalMaterial({
    color: colorCasco, roughness: 0.22, metalness: 0.0, clearcoat: 0.8, clearcoatRoughness: 0.12,
    side: THREE.DoubleSide,
  });
  // Antiincrustante oscuro bajo la flotación; la línea sube un poco hacia proa.
  casco.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vPosYate;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPosYate = position;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vPosYate;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        float limYate = 0.06 + 0.22 * smoothstep(3.5, 7.2, vPosYate.x);
        // Por dentro (caras traseras) el casco es forro blanco, sin antiincrustante.
        float obraViva = gl_FrontFacing ? step(limYate, vPosYate.y) : 1.0;
        diffuseColor.rgb = mix(vec3(0.012, 0.014, 0.016), diffuseColor.rgb, obraViva);`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = mix(0.55, roughnessFactor, obraViva);`);
  };
  casco.customProgramCacheKey = () => 'casco-d50';

  const teca = new THREE.MeshStandardMaterial({ color: 0xffffff, map: texturaTeca(), roughness: 0.7 });
  const roble = texturaRoble();
  return {
    casco,
    blanco: new THREE.MeshPhysicalMaterial({
      color: colorCasco, roughness: 0.3, clearcoat: 0.5, clearcoatRoughness: 0.2, side: THREE.DoubleSide,
    }),
    teca,
    vidrio: new THREE.MeshPhysicalMaterial({
      color: 0x0a0f13, roughness: 0.04, metalness: 0.2, clearcoat: 1, clearcoatRoughness: 0.03,
      transparent: true, opacity: 0.78, side: THREE.DoubleSide, envMapIntensity: 1.3,
    }),
    vidrioCasco: new THREE.MeshPhysicalMaterial({
      color: 0x050607, roughness: 0.06, metalness: 0.3, clearcoat: 1, clearcoatRoughness: 0.04,
      side: THREE.DoubleSide,
    }),
    negro: new THREE.MeshStandardMaterial({ color: 0x121416, roughness: 0.45, metalness: 0.3 }),
    inox: new THREE.MeshStandardMaterial({ color: 0xd4d8db, roughness: 0.15, metalness: 1.0 }),
    cojin: new THREE.MeshStandardMaterial({ color: 0xd9d0bf, roughness: 0.92 }),
    cojinOscuro: new THREE.MeshStandardMaterial({ color: 0x3b3e41, roughness: 0.9 }),
    solar: new THREE.MeshPhysicalMaterial({
      color: 0xffffff, map: texturaSolar(), roughness: 0.12, metalness: 0.4, clearcoat: 1, clearcoatRoughness: 0.05,
    }),
    motor: new THREE.MeshStandardMaterial({ color: 0x1b1d20, roughness: 0.35, metalness: 0.5 }),
    pantalla: new THREE.MeshStandardMaterial({ color: 0x05080c, emissive: 0x16344f, emissiveIntensity: 0.7, roughness: 0.2 }),
    logo: new THREE.MeshPhysicalMaterial({
      map: texturaTexto('de antonio yachts', 1024, 72, 44), roughness: 0.2, clearcoat: 1, side: THREE.DoubleSide,
    }),
    placa: new THREE.MeshPhysicalMaterial({
      map: texturaTexto('D50 COUPÉ', 256, 40, 26), roughness: 0.2, clearcoat: 1, side: THREE.DoubleSide,
    }),
    rejilla: new THREE.MeshStandardMaterial({ map: texturaRejilla(), roughness: 0.6, side: THREE.DoubleSide }),
    bandera: new THREE.MeshStandardMaterial({ map: texturaBandera(), roughness: 0.85, side: THREE.DoubleSide }),
    // Interiores.
    roble: new THREE.MeshStandardMaterial({ map: roble, roughness: 0.55, side: THREE.DoubleSide }),
    sueloInterior: new THREE.MeshStandardMaterial({ color: 0xb89a78, map: roble, roughness: 0.45 }),
    lacado: new THREE.MeshStandardMaterial({ color: 0xece9e2, roughness: 0.35, side: THREE.DoubleSide }),
    tapiz: new THREE.MeshStandardMaterial({ color: 0xcfc6b6, roughness: 0.95 }),
    tapizAcento: new THREE.MeshStandardMaterial({ color: 0x6e7c80, roughness: 0.95 }),
    lino: new THREE.MeshStandardMaterial({ color: 0xf4f2ec, roughness: 0.9 }),
    ceramica: new THREE.MeshStandardMaterial({ color: 0xf6f6f4, roughness: 0.15 }),
    marmol: new THREE.MeshStandardMaterial({ color: 0xe4e0da, roughness: 0.2 }),
    espejo: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.02, metalness: 1 }),
    mampara: new THREE.MeshPhysicalMaterial({
      color: 0xdfe9ea, roughness: 0.05, transparent: true, opacity: 0.25, side: THREE.DoubleSide,
    }),
    ventanaInterior: new THREE.MeshStandardMaterial({
      color: 0x9fb8c4, emissive: 0x7d98a8, emissiveIntensity: 0.8, roughness: 0.1, side: THREE.DoubleSide,
    }),
    led: new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff1d6, emissiveIntensity: 1.5 }),
    rojo: new THREE.MeshStandardMaterial({ color: 0x400000, emissive: 0xff2010, emissiveIntensity: 0.6 }),
    verde: new THREE.MeshStandardMaterial({ color: 0x003000, emissive: 0x10ff40, emissiveIntensity: 0.6 }),
  };
}

/* ===================== Casco ===================== */
function crearCasco(M) {
  const g = new THREE.Group(); g.name = 'yate_casco';
  const N = 110, K_COSTADO = 8, K_FONDO = 7;
  const costado = [[], []], fondo = [[], []];
  for (let i = 0; i < N; i++) {
    const s = i / (N - 1), x0 = xBase(s);
    const yS = regalaY(x0), zS = regalaZ(s), yC = pantoqueY(s), zC = pantoqueZ(s), yK = quillaY(s);
    [-1, 1].forEach((lado, l) => {
      const fc = [], ff = [];
      for (let k = 0; k <= K_COSTADO; k++) {
        const f = k / K_COSTADO, y = lerp(yS, yC, f);
        fc.push(V(x0 + lanzamiento(s, y), y, lado * (lerp(zS, zC, f) + abombado(f, zC))));
      }
      for (let k = 0; k <= K_FONDO; k++) {
        const f = k / K_FONDO, y = lerp(yC, yK, f) - abombado(f, zC);
        ff.push(V(x0 + lanzamiento(s, y), y, lado * lerp(zC, 0, f)));
      }
      costado[l].push(fc); fondo[l].push(ff);
    });
  }
  // Costado y fondo por separado: la arista del pantoque queda viva.
  for (let l = 0; l < 2; l++) {
    g.add(new THREE.Mesh(malla(costado[l], l === 1), M.casco));
    g.add(new THREE.Mesh(malla(fondo[l], l === 1), M.casco));
  }

  // Deflector de spray en el pantoque (repisa que marca la línea curva de la proa) y
  // dos redanes longitudinales por banda en el fondo.
  for (const lado of [-1, 1]) {
    const repisa = [], redanes = [[], []];
    for (let i = 0; i <= 80; i++) {
      const s = lerp(0.2, 0.985, i / 80), x0 = xBase(s), yC = pantoqueY(s), zC = pantoqueZ(s), yK = quillaY(s);
      const vuelo = 0.05 * Math.min(1, zC / 0.4);
      const xs = y => x0 + lanzamiento(s, y);
      repisa.push([V(xs(yC), yC, lado * zC), V(xs(yC), yC - 0.012, lado * (zC + vuelo)),
        V(xs(yC), yC - 0.055, lado * (zC + 0.2 * vuelo))]);
      [0.33, 0.66].forEach((f, k) => {
        const y = lerp(yC, yK, f) - abombado(f, zC), z = zC * (1 - f);
        redanes[k].push([V(xs(y), y, lado * z), V(xs(y), y - 0.035 * (1 - s * 0.6), lado * (z + 0.02))]);
      });
    }
    g.add(new THREE.Mesh(malla(repisa, lado > 0), M.casco));
    for (const r of redanes) g.add(new THREE.Mesh(malla(r, lado > 0), M.casco));
  }

  // Espejo de popa: la sección s = 0 cerrada por arriba.
  const sec = costado[0][0].concat(fondo[0][0].slice(1));
  const contorno = sec.concat(sec.slice(0, -1).reverse().map(p => V(p.x, p.y, -p.z)));
  const espejo = new THREE.ShapeGeometry(new THREE.Shape(contorno.map(p => new THREE.Vector2(p.z, p.y))));
  espejo.rotateY(-Math.PI / 2);
  espejo.translate(X_ESPEJO, 0, 0);
  g.add(new THREE.Mesh(espejo, M.casco));

  // Ventanas del casco, franja con el nombre a proa, placa de modelo y tomas de aire.
  for (const lado of [-1, 1]) {
    g.add(parcheCostado(-1.43, 0.74, 0.55, 0.88, lado, M.vidrioCasco));
    g.add(parcheCostado(4.45, 6.06, 0.68, 1.05, lado, M.vidrioCasco));
    g.add(parcheCostado(5.55, 7.0, 1.70, 1.80, lado, M.logo));
    g.add(parcheCostado(-3.05, -2.35, 0.50, 0.57, lado, M.placa));
    g.add(parcheCostado(-5.35, -4.65, 1.0, 1.22, lado, M.rejilla));
  }
  return g;
}

/* ===================== Cubiertas, bañera y plataforma ===================== */
const PROA_HUECO = { x0: 3.4, x1: 6.1, margen: 0.42, suelo: 1.80 };
function contornoHuecoProa(n = 20) {
  const bab = [], est = [];
  for (let i = 0; i <= n; i++) {
    const x = lerp(PROA_HUECO.x0, PROA_HUECO.x1, i / n);
    const w = regalaZ(sDeX(x)) - PROA_HUECO.margen;
    bab.push({ x, z: -w }); est.push({ x, z: w });
  }
  return bab.concat(est.reverse());
}

function crearCubiertas(M) {
  const g = new THREE.Group(); g.name = 'yate_cubiertas';

  // Tapa de motores (fuerabordas escondidos bajo el solárium), bañera y pasillos.
  g.add(new THREE.Mesh(plano(contornoCubierta(X_ESPEJO, X_BANERA, Y_MOTORES), Y_MOTORES), M.blanco));
  g.add(new THREE.Mesh(plano(contornoCubierta(X_BANERA, X_TIMONERA, Y_BANERA), Y_BANERA + 0.003), M.teca));
  const e = ESCALERA;
  g.add(new THREE.Mesh(plano(contornoCubierta(X_TIMONERA, X_PROA, Y_PASILLO), Y_PASILLO + 0.003,
    [[{ x: e.x0, z: e.z0 }, { x: e.x1, z: e.z0 }, { x: e.x1, z: e.z1 }, { x: e.x0, z: e.z1 }]]), M.teca));

  // Techos de la cubierta inferior (cara de abajo de la bañera, la timonera y el salón de proa).
  // Un poco de emisión simula la luz interior que la sombra del sol no deja llegar.
  const techo = M.lacado.clone(); techo.emissive = new THREE.Color(0x4a4845);
  g.add(new THREE.Mesh(plano(contornoCubierta(X_COMEDOR, X_TIMONERA, Y_BANERA), Y_BANERA - 0.01), techo));
  g.add(new THREE.Mesh(plano(contornoCubierta(X_TIMONERA, X_PROA, Y_PASILLO), Y_PASILLO - 0.01,
    [[{ x: e.x0, z: e.z0 }, { x: e.x1, z: e.z0 }, { x: e.x1, z: e.z1 }, { x: e.x0, z: e.z1 }]]), techo));
  g.add(new THREE.Mesh(plano(contornoHuecoProa(), PROA_HUECO.suelo - 0.01), techo));

  // Frentes verticales entre niveles.
  const frente = (x, y0, y1) => {
    const w0 = anchoInterior(x, y0), w1 = anchoInterior(x, y1);
    return new THREE.Mesh(malla([[V(x, y0, -w0), V(x, y0, w0)], [V(x, y1, -w1), V(x, y1, w1)]]), M.blanco);
  };
  g.add(frente(X_BANERA, Y_BANERA, Y_MOTORES), frente(X_TIMONERA, Y_BANERA, Y_PASILLO),
    frente(X_PROA, Y_PASILLO, regalaY(X_PROA)));

  // Cubierta de proa a ras de regala, con el hueco del salón de proa.
  const s0 = sDeX(X_PROA), bab = [], est = [];
  for (let i = 0; i <= 40; i++) {
    const s = lerp(s0, 1, i / 40), y = regalaY(xBase(s));
    const p = { x: xBase(s) + lanzamiento(s, y), z: regalaZ(s) };
    bab.push({ x: p.x, z: -p.z }); est.push(p);
  }
  const hueco = contornoHuecoProa();
  g.add(new THREE.Mesh(plano(bab.concat(est.reverse().slice(1)), 0, [hueco], x => regalaY(x) + 0.004), M.blanco));
  g.add(new THREE.Mesh(plano(hueco, PROA_HUECO.suelo), M.teca));
  const lazo = hueco.concat([hueco[0]]);
  g.add(new THREE.Mesh(malla([
    lazo.map(p => V(p.x, regalaY(p.x) + 0.004, p.z)),
    lazo.map(p => V(p.x, PROA_HUECO.suelo, p.z)),
  ]), M.blanco));

  // Regala (tapa) y cara interior de la borda desde el espejo hasta la proa.
  const xs = [];
  for (let i = 0; i <= 90; i++) xs.push(lerp(X_ESPEJO, X_PROA, i / 90));
  for (const xp of [X_BANERA, X_TIMONERA]) xs.push(xp - 1e-3, xp + 1e-3);
  xs.sort((a, b) => a - b);
  for (const lado of [-1, 1]) {
    const tapa = [[], []], borda = [[], []];
    for (const x of xs) {
      const s = sDeX(x), yS = regalaY(x), zS = regalaZ(s), yD = cubiertaY(x);
      tapa[0].push(V(x, yS, lado * zS)); tapa[1].push(V(x, yS, lado * (zS - 0.1)));
      borda[0].push(V(x, yS, lado * (zS - 0.1))); borda[1].push(V(x, yD, lado * anchoInterior(x, yD)));
    }
    g.add(new THREE.Mesh(malla(tapa), M.blanco), new THREE.Mesh(malla(borda), M.blanco));
  }

  // Plataforma de baño: canto en cuña (fina en la punta) con teca encima.
  const plat = rectRedondeado(-7.45, X_ESPEJO + 0.05, 2.0, 2.0, 0.55, 0.01);
  const cuerpo = losa(plat, 0.21, 0.3);
  const pa = cuerpo.attributes.position;
  for (let i = 0; i < pa.count; i++) if (pa.getY(i) < 0.4) pa.setY(i, lerp(0.42, 0.12, clamp01((pa.getX(i) + 7.45) / 1.73)));
  cuerpo.computeVertexNormals();
  g.add(new THREE.Mesh(cuerpo, M.blanco));
  g.add(new THREE.Mesh(plano(rectRedondeado(-7.42, X_ESPEJO, 1.97, 1.97, 0.52, 0.01), 0.513), M.teca));

  // Escalera de popa por babor: de la plataforma a la tapa de motores.
  [[0.81, -6.62], [1.11, -6.32]].forEach(([y, x0]) => {
    g.add(caja(M.blanco, x0, X_ESPEJO, 0.5, y - 0.02, -1.9, -1.2));
    g.add(caja(M.teca, x0, X_ESPEJO, y - 0.02, y, -1.9, -1.2));
  });
  // Peldaños de la bañera a la timonera y de los pasillos a la proa.
  g.add(caja(M.blanco, X_TIMONERA - 0.3, X_TIMONERA, Y_BANERA, 1.23, -1.9, 1.9));
  g.add(caja(M.teca, X_TIMONERA - 0.3, X_TIMONERA, 1.23, 1.25, -1.9, 1.9));
  for (const lado of [-1, 1]) for (const [x0, y] of [[1.55, 1.8], [1.82, 2.05]]) {
    g.add(caja(M.teca, x0, X_PROA, y - 0.03, y, lado > 0 ? 1.76 : -2.05, lado > 0 ? 2.05 : -1.76));
    g.add(caja(M.blanco, x0, X_PROA, Y_PASILLO, y - 0.03, lado > 0 ? 1.76 : -2.05, lado > 0 ? 2.05 : -1.76));
  }
  return g;
}

/* ===================== Timonera y techo ===================== */
const Y_TECHO = 3.23, W_TIMONERA = 1.72;
const retranqueo = x => 0.4 * ss(1.2, 2.6, x);                       // el parabrisas cae hacia proa
const bajoVidrio = x => 2.05 + 0.26 * ss(1.5, 2.1, x);
const arriba = p => V(p.x - retranqueo(p.x), 3.2, p.z * 0.97);

function crearTimonera(M) {
  const g = new THREE.Group(); g.name = 'yate_timonera';
  const paneles = [];
  for (const lado of [-1, 1]) {
    const lat = [];
    for (let i = 0; i <= 14; i++) { const x = lerp(X_TIMONERA, X_PROA, i / 14); lat.push(V(x, bajoVidrio(x), lado * W_TIMONERA)); }
    paneles.push(lat, [V(X_PROA, 2.31, lado * W_TIMONERA), V(2.6, 2.31, lado * 1.2)]);
    // Brazola blanca bajo el vidrio lateral.
    g.add(new THREE.Mesh(malla([lat.map(p => V(p.x, Y_PASILLO, p.z)), lat]), M.blanco));
  }
  paneles.push([V(2.6, 2.31, -1.2), V(2.6, 2.31, 1.2)]);
  paneles.push([V(X_TIMONERA, 1.58, -W_TIMONERA), V(X_TIMONERA, 1.58, W_TIMONERA)]);
  for (const base of paneles) {
    g.add(new THREE.Mesh(malla([base, base.map(arriba)]), M.vidrio));
    // Marco negro abajo y arriba.
    g.add(new THREE.Mesh(malla([base, base.map(p => V(p.x - retranqueo(p.x) * 0.1, p.y + 0.07, p.z))]), M.negro));
    const alto = base.map(arriba);
    g.add(new THREE.Mesh(malla([alto.map(p => V(p.x, 3.08, p.z)), alto.map(p => V(p.x, Y_TECHO, p.z))]), M.negro));
  }
  // Montantes.
  const montantes = [];
  for (const lado of [-1, 1]) {
    montantes.push(V(X_TIMONERA, 1.58, lado * W_TIMONERA), V(0.95, bajoVidrio(0.95), lado * W_TIMONERA),
      V(X_PROA, 2.31, lado * W_TIMONERA), V(2.6, 2.31, lado * 1.2), V(X_TIMONERA, 1.58, lado * 0.55),
      V(2.6, 2.31, lado * 0.4));
  }
  for (const b of montantes) g.add(barra(b, arriba(b), 0.07, 0.07, M.negro));
  // Limpiaparabrisas.
  for (const z of [-0.55, 0.55]) g.add(barra(V(2.58, 2.4, z), V(2.4, 2.95, z + 0.2), 0.02, 0.02, M.negro));

  return g;
}

function crearTecho(M) {
  const g = new THREE.Group(); g.name = 'yate_techo';
  const X0 = -4.2, X1 = 3.3, ESPESOR = 0.28, B = 0.05;
  g.add(new THREE.Mesh(losa(rectRedondeado(X0, X1, 2.1, 1.95, 0.25, 0.75), Y_TECHO, ESPESOR, B), M.blanco));
  const yArriba = Y_TECHO + ESPESOR + 0.004;
  // Paneles solares: uno grande a proa y otro sobre la bañera.
  g.add(new THREE.Mesh(plano(rectRedondeado(0.0, 2.95, 1.72, 1.6, 0.08, 0.55), yArriba), M.solar));
  g.add(new THREE.Mesh(plano(rectRedondeado(-3.25, -0.25, 1.72, 1.72, 0.08, 0.08), yArriba), M.solar));
  // Montantes negros que sostienen el techo sobre la bañera.
  for (const lado of [-1, 1]) {
    const z = lado * 2.03;
    g.add(barra(V(-2.6, regalaY(-2.6), z), V(-2.6, Y_TECHO, z), 0.08, 0.05, M.negro));
  }
  // Mástil de radar, domo, antenas y asta con bandera.
  g.add(caja(M.negro, -3.75, -3.35, yArriba, yArriba + 0.3, -0.2, 0.2, 0.04));
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.12, 32), M.negro);
  base.position.set(-3.55, yArriba + 0.36, 0); g.add(base);
  const domo = new THREE.Mesh(new THREE.SphereGeometry(0.3, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2), M.negro);
  domo.scale.y = 0.6; domo.position.set(-3.55, yArriba + 0.42, 0); g.add(domo);
  const camara = new THREE.Mesh(new THREE.SphereGeometry(0.1, 16, 12), M.negro);
  camara.position.set(-3.3, yArriba + 0.72, 0); g.add(camara);
  g.add(barra(V(-3.3, yArriba + 0.42, 0), V(-3.3, yArriba + 0.64, 0), 0.05, 0.05, M.negro));
  for (const z of [-0.45, 0.45]) g.add(barra(V(-3.4, yArriba + 0.3, z), V(-3.75, yArriba + 1.6, z), 0.025, 0.025, M.blanco));
  const astaPie = V(-4.0, yArriba, 0), astaTope = V(-4.3, yArriba + 0.95, 0);
  g.add(barra(astaPie, astaTope, 0.025, 0.025, M.inox));
  const geoBandera = new THREE.PlaneGeometry(0.6, 0.4, 12, 6);
  geoBandera.translate(-0.3, 0, 0);
  const bandera = new THREE.Mesh(geoBandera, M.bandera);
  bandera.position.set(astaTope.x, astaTope.y - 0.22, 0);
  bandera.userData.base = geoBandera.attributes.position.array.slice();
  g.add(bandera);
  g.userData.bandera = bandera;
  return g;
}

/* ===================== Muebles de bañera y proa ===================== */
function crearMuebles(M) {
  const g = new THREE.Group(); g.name = 'yate_muebles';
  // Solárium de popa sobre los motores, con respaldo doble hacia la bañera.
  g.add(caja(M.cojinOscuro, -5.6, -4.3, Y_MOTORES, Y_MOTORES + 0.2, -1.85, 1.85, 0.06));
  g.add(caja(M.blanco, -4.34, -3.9, Y_MOTORES, Y_MOTORES + 0.35, -1.95, 1.95));
  g.add(caja(M.cojinOscuro, -4.32, -3.96, Y_MOTORES + 0.35, 2.08, -1.85, 1.85, 0.07));
  // Comedor de bañera: sofá corrido a popa y a las dos bandas, con dos mesas de teca.
  g.add(caja(M.blanco, -3.9, -3.35, Y_BANERA, 1.33, -1.9, 1.9));
  g.add(caja(M.cojin, -3.9, -3.33, 1.33, 1.46, -1.85, 1.85, 0.05));
  g.add(caja(M.cojin, -3.92, -3.76, 1.46, 1.9, -1.8, 1.8, 0.05));
  const pie = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.67, 16), M.inox);
  for (const lado of [-1, 1]) {
    const zi = lado * 1.45, ze = lado * 1.97;
    g.add(caja(M.blanco, -3.35, -1.25, Y_BANERA, 1.33, Math.min(zi, ze), Math.max(zi, ze)));
    g.add(caja(M.cojin, -3.35, -1.27, 1.33, 1.46, Math.min(zi, ze) + 0.02, Math.max(zi, ze) - 0.02, 0.05));
    const zr = lado * 1.86;
    g.add(caja(M.cojin, -3.3, -1.3, 1.46, 1.72, Math.min(zr, ze), Math.max(zr, ze), 0.05));
    g.add(caja(M.teca, -3.1, -1.75, 1.62, 1.66, lado > 0 ? 0.08 : -1.0, lado > 0 ? 1.0 : -0.08, 0.015));
    const p = pie.clone(); p.position.set(-2.42, Y_BANERA + 0.335, lado * 0.54); g.add(p);
  }

  // Salón de proa: banco de popa con respaldo, mesa y solárium delantero.
  const yS = PROA_HUECO.suelo, w = x => regalaZ(sDeX(x)) - PROA_HUECO.margen - 0.04;
  g.add(caja(M.blanco, 3.44, 3.95, yS, 2.12, -w(3.44), w(3.44)));
  g.add(caja(M.cojin, 3.44, 3.95, 2.12, 2.25, -w(3.44) + 0.04, w(3.44) - 0.04, 0.05));
  g.add(caja(M.cojin, 3.42, 3.58, 2.25, 2.5, -w(3.44) + 0.06, w(3.44) - 0.06, 0.05));
  g.add(caja(M.teca, 4.2, 4.75, 2.14, 2.18, -0.5, 0.5, 0.015));
  // Asientos laterales del salón de proa, con respaldo contra la brazola.
  for (const lado of [-1, 1]) {
    const wl = w(4.9), zi = lado * (wl - 0.45), ze = lado * wl, zr = lado * (wl - 0.13);
    g.add(caja(M.blanco, 3.95, 4.9, yS, 2.12, Math.min(zi, ze), Math.max(zi, ze)));
    g.add(caja(M.cojin, 3.97, 4.88, 2.12, 2.24, Math.min(zi, ze) + 0.02, Math.max(zi, ze) - 0.02, 0.05));
    g.add(caja(M.cojin, 3.97, 4.88, 2.24, 2.5, Math.min(zr, ze), Math.max(zr, ze), 0.05));
  }
  const pie2 = pie.clone(); pie2.scale.y = 0.5; pie2.position.set(4.47, yS + 0.17, 0); g.add(pie2);
  const sol = [];
  for (let i = 0; i <= 12; i++) { const x = lerp(5.0, 6.05, i / 12); sol.push({ x, z: -w(x) }); }
  for (let i = 12; i >= 0; i--) { const x = lerp(5.0, 6.05, i / 12); sol.push({ x, z: w(x) }); }
  g.add(new THREE.Mesh(losa(sol, yS, 0.3, 0), M.blanco));
  g.add(new THREE.Mesh(losa(sol.map(p => ({ x: p.x, z: p.z * 0.98 })), yS + 0.3, 0.16, 0.05), M.cojin));
  return g;
}

/* ===================== Timonera por dentro ===================== */
// Timón a estribor con dos asientos de pedestal, dos butacas a babor y, a popa, la cocina
// partida en dos muebles (cocina a estribor, consola con nevera a babor) con paso central.
function asiento(M, x, z, alto = 0.5) {
  const g = new THREE.Group();
  const y = Y_PASILLO + alto;
  g.add(caja(M.inox, x - 0.05, x + 0.05, Y_PASILLO, y - 0.06, z - 0.05, z + 0.05));
  g.add(caja(M.inox, x - 0.2, x + 0.2, Y_PASILLO, Y_PASILLO + 0.02, z - 0.2, z + 0.2, 0.01));
  g.add(caja(M.tapiz, x - 0.24, x + 0.26, y - 0.06, y + 0.07, z - 0.24, z + 0.24, 0.05));
  const resp = caja(M.tapiz, x - 0.3, x - 0.18, y + 0.02, y + 0.62, z - 0.23, z + 0.23, 0.05);
  resp.rotation.z = 0.12; g.add(resp);
  return g;
}

function crearSalon(M) {
  const g = new THREE.Group(); g.name = 'yate_salon';
  const e = ESCALERA;
  // Consolas de proa a los dos lados de la escalera; el salpicadero la cruza por arriba.
  g.add(caja(M.lacado, 1.55, X_PROA, Y_PASILLO, 2.28, e.z1 + 0.05, 1.66));
  g.add(caja(M.lacado, 1.55, X_PROA, Y_PASILLO, 2.28, -1.66, e.z0 - 0.05));
  g.add(caja(M.lacado, 1.8, X_PROA, 2.02, 2.28, e.z0 - 0.05, e.z1 + 0.05));
  const salpicadero = caja(M.negro, 1.5, 2.0, 2.26, 2.3, -1.64, 1.64, 0.01);
  salpicadero.rotation.z = 0.35; g.add(salpicadero);
  for (const z of [0.72, 1.3]) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.52), M.pantalla);
    p.position.set(1.74, 2.46, z); p.lookAt(V(0.9, 3.0, z)); g.add(p);
  }
  const pCopiloto = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.45), M.pantalla);
  pCopiloto.position.set(1.74, 2.46, -1.0); pCopiloto.lookAt(V(0.9, 3.0, -1.0)); g.add(pCopiloto);
  const rueda = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.02, 10, 40), M.negro);
  rueda.position.set(1.42, 2.28, 1.0); rueda.rotation.set(0, Math.PI / 2, 0); rueda.rotateX(0.45);
  g.add(rueda);
  g.add(barra(V(1.45, 2.28, 1.0), V(1.62, 2.2, 1.0), 0.04, 0.04, M.inox));
  g.add(caja(M.negro, 1.45, 1.7, 2.28, 2.36, 0.35, 0.55, 0.02));            // mandos de motor
  for (const z of [0.4, 0.5]) g.add(barra(V(1.55, 2.34, z), V(1.45, 2.5, z), 0.025, 0.025, M.inox));
  for (const z of [0.72, 1.3]) g.add(asiento(M, 0.95, z));
  for (const z of [-0.72, -1.3]) g.add(asiento(M, 1.05, z, 0.45));

  // Cocina (estribor) y consola con nevera (babor) contra el mamparo de popa.
  const yEnc = Y_PASILLO + 0.9;
  g.add(caja(M.lacado, -0.28, 0.35, Y_PASILLO, yEnc - 0.03, 0.47, 1.66));
  g.add(caja(M.marmol, -0.3, 0.38, yEnc - 0.03, yEnc, 0.45, 1.68, 0.01));
  g.add(caja(M.negro, -0.2, 0.25, yEnc, yEnc + 0.005, 1.1, 1.58));          // vitrocerámica
  g.add(caja(M.inox, -0.18, 0.2, yEnc - 0.1, yEnc + 0.003, 0.6, 0.98));     // fregadero
  g.add(barra(V(-0.22, yEnc, 0.79), V(-0.22, yEnc + 0.3, 0.79), 0.02, 0.02, M.inox));
  g.add(caja(M.lacado, -0.28, 0.35, Y_PASILLO, yEnc - 0.03, -1.66, -0.47));
  g.add(caja(M.marmol, -0.3, 0.38, yEnc - 0.03, yEnc, -1.68, -0.45, 0.01));
  g.add(caja(M.inox, 0.352, 0.36, Y_PASILLO + 0.1, Y_PASILLO + 0.8, -1.5, -0.95));   // puerta de la nevera
  // Tiradores.
  for (const z of [0.9, 1.4, -0.7]) g.add(caja(M.inox, 0.36, 0.38, yEnc - 0.12, yEnc - 0.1, z - 0.12, z + 0.12));

  // Escalera a la cubierta inferior: seis peldaños de roble con pasamanos.
  const nP = 6, huella = (e.x1 - e.x0) / nP, tabica = (Y_PASILLO - Y_VESTIBULO) / nP;
  for (let k = 1; k <= nP; k++) {
    const y = Y_PASILLO - k * tabica, x0 = e.x0 + (k - 1) * huella;
    g.add(caja(M.roble, x0, x0 + huella + 0.03, y - 0.04, y, e.z0 + 0.02, e.z1 - 0.02));
  }
  g.add(barra(V(e.x0, Y_PASILLO + 0.8, e.z0 + 0.02), V(e.x1, Y_VESTIBULO + 0.9, e.z0 + 0.02), 0.03, 0.03, M.inox));

  // Focos en el techo de la timonera y de la bañera.
  for (const x of [-3.6, -2.9, -2.2, -1.5, -0.8, 0.3, 1.2, 2.1]) for (const z of [-1.1, 1.1]) {
    const f = new THREE.Mesh(new THREE.CircleGeometry(0.035, 16), M.led);
    f.rotation.x = Math.PI / 2; f.position.set(x, Y_TECHO - 0.002, z); g.add(f);
  }
  return g;
}

/* ===================== Cubierta inferior ===================== */
// Mamparo transversal en x del suelo y0 al techo y1, con vanos de puerta {z0, z1, alto}.
function mamparo(x, y0, y1, vanos, mat) {
  const w = y => anchoInterior(x, y) - 0.01, borde = [];
  for (let i = 0; i <= 12; i++) { const y = lerp(y0, y1, i / 12); borde.push(new THREE.Vector2(w(y), y)); }
  for (let i = 12; i >= 0; i--) { const y = lerp(y0, y1, i / 12); borde.push(new THREE.Vector2(-w(y), y)); }
  const forma = new THREE.Shape(borde);
  for (const v of vanos) forma.holes.push(new THREE.Path([
    new THREE.Vector2(v.z0, y0 + 0.02), new THREE.Vector2(v.z1, y0 + 0.02),
    new THREE.Vector2(v.z1, v.alto), new THREE.Vector2(v.z0, v.alto)]));
  const geo = new THREE.ShapeGeometry(forma);
  geo.rotateY(-Math.PI / 2);
  geo.translate(x, 0, 0);
  return new THREE.Mesh(geo, mat);
}

function crearInterior(M) {
  const g = new THREE.Group(); g.name = 'yate_interior';
  // Suelos y escalones entre zonas.
  g.add(new THREE.Mesh(plano(contornoCubierta(X_COMEDOR, X_VESTIBULO, Y_COMEDOR), Y_COMEDOR), M.sueloInterior));
  g.add(new THREE.Mesh(plano(contornoCubierta(X_VESTIBULO, X_ARMADOR, Y_VESTIBULO), Y_VESTIBULO), M.sueloInterior));
  g.add(new THREE.Mesh(plano(contornoCubierta(X_ARMADOR, X_PROA_INT, Y_ARMADOR), Y_ARMADOR), M.sueloInterior));
  g.add(mamparo(X_VESTIBULO + 0.001, Y_COMEDOR, Y_VESTIBULO, [], M.lacado));
  g.add(mamparo(X_ARMADOR + 0.001, Y_VESTIBULO, Y_ARMADOR, [], M.lacado));
  g.add(caja(M.sueloInterior, X_ARMADOR - 0.25, X_ARMADOR, Y_VESTIBULO, Y_VESTIBULO + 0.17, -0.35, 0.35));

  // Mamparos con sus puertas.
  g.add(mamparo(X_COMEDOR, Y_COMEDOR, Y_BANERA - 0.01, [], M.roble));
  g.add(mamparo(X_VESTIBULO, Y_COMEDOR, Y_PASILLO - 0.01, [{ z0: -1.15, z1: -0.5, alto: 1.45 }], M.roble));
  g.add(mamparo(X_ARMADOR, Y_VESTIBULO, 2.29, [{ z0: -0.35, z1: 0.35, alto: 1.95 }], M.roble));
  g.add(mamparo(X_PROA_INT, Y_ARMADOR, PROA_HUECO.suelo - 0.01, [], M.roble));

  // Luz de día por las ventanas del casco, vista desde dentro.
  for (const lado of [-1, 1]) {
    g.add(parcheCostado(-1.43, 0.74, 0.55, 0.88, lado, M.ventanaInterior, -0.03));
    g.add(parcheCostado(4.45, 6.06, 0.68, 1.05, lado, M.ventanaInterior, -0.03));
  }

  // Comedor en U a lo ancho del barco con mesa central (se convierte en cama doble).
  const yAs = Y_COMEDOR + 0.42, wC = x => anchoInterior(x, 0.2) - 0.02;
  const wS = x => anchoInterior(x, Y_COMEDOR + 0.02) - 0.02;      // el casco se cierra hacia el fondo
  g.add(caja(M.roble, X_COMEDOR, X_COMEDOR + 0.55, Y_COMEDOR, yAs - 0.1, -wS(X_COMEDOR), wS(X_COMEDOR)));
  g.add(caja(M.tapiz, X_COMEDOR + 0.02, X_COMEDOR + 0.57, yAs - 0.1, yAs, -wC(-1.2) + 0.05, wC(-1.2) - 0.05, 0.04));
  g.add(caja(M.tapiz, X_COMEDOR + 0.01, X_COMEDOR + 0.15, yAs, yAs + 0.45, -wC(-1.2) + 0.1, wC(-1.2) - 0.1, 0.05));
  for (const lado of [-1, 1]) {
    const x0 = X_COMEDOR + 0.55, x1 = 0.55, w = wC(0), zi = lado * (w - 0.55), ze = lado * w;
    const zb = lado * Math.min(wS(x0), wS(x1));
    g.add(caja(M.roble, x0, x1, Y_COMEDOR, yAs - 0.1, Math.min(zi, zb), Math.max(zi, zb)));
    g.add(caja(M.tapiz, x0, x1 - 0.02, yAs - 0.1, yAs, Math.min(zi, ze) + 0.03, Math.max(zi, ze) - 0.03, 0.04));
    const zr = lado * (w - 0.14);
    g.add(caja(M.tapizAcento, x0 + 0.02, x1 - 0.04, yAs, yAs + 0.38, Math.min(zr, ze), Math.max(zr, ze), 0.05));
  }
  g.add(caja(M.roble, -0.75, 0.25, yAs + 0.28, yAs + 0.32, -0.55, 0.55, 0.01));
  const pie = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, yAs + 0.28 - Y_COMEDOR, 16), M.inox);
  pie.position.set(-0.25, (Y_COMEDOR + yAs + 0.28) / 2, 0); g.add(pie);

  // Baño a estribor: ducha separada por mampara, inodoro y lavabo con espejo.
  const tabique = new THREE.Shape([
    new THREE.Vector2(X_VESTIBULO, Y_VESTIBULO), new THREE.Vector2(X_ARMADOR, Y_VESTIBULO),
    new THREE.Vector2(X_ARMADOR, 2.29), new THREE.Vector2(X_PROA, 2.29),
    new THREE.Vector2(X_PROA, Y_PASILLO - 0.01), new THREE.Vector2(X_VESTIBULO, Y_PASILLO - 0.01)]);
  tabique.holes.push(new THREE.Path([
    new THREE.Vector2(2.35, Y_VESTIBULO + 0.02), new THREE.Vector2(2.95, Y_VESTIBULO + 0.02),
    new THREE.Vector2(2.95, 1.95), new THREE.Vector2(2.35, 1.95)]));
  const geoT = new THREE.ShapeGeometry(tabique); geoT.translate(0, 0, ESCALERA.z1 + 0.05);
  g.add(new THREE.Mesh(geoT, M.lacado));
  const wB = anchoInterior(1.4, 0.4), wP = anchoInterior(X_VESTIBULO, Y_VESTIBULO + 0.02);
  g.add(caja(M.ceramica, X_VESTIBULO + 0.02, 1.85, Y_VESTIBULO, Y_VESTIBULO + 0.06, 0.45, wP - 0.02));
  const mampara = new THREE.Mesh(new THREE.PlaneGeometry(wB - 0.45, 1.8), M.mampara);
  mampara.rotation.y = Math.PI / 2; mampara.position.set(1.9, Y_VESTIBULO + 0.95, (0.45 + wB) / 2); g.add(mampara);
  g.add(barra(V(1.2, 1.4, wB - 0.1), V(1.2, 1.1, wB - 0.1), 0.03, 0.03, M.inox));   // rociador
  const wV = anchoInterior(2.3, 0.6);
  g.add(caja(M.roble, 1.95, 2.3, Y_VESTIBULO, 0.75, wV - 0.5, anchoInterior(1.95, Y_VESTIBULO + 0.02) - 0.02));
  g.add(caja(M.marmol, 1.93, 2.32, 0.75, 0.78, wV - 0.52, wV));
  const lavabo = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.12, 0.1, 24), M.ceramica);
  lavabo.position.set(2.12, 0.83, wV - 0.26); g.add(lavabo);
  const espejo = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.5), M.espejo);
  espejo.position.set(1.955, 1.2, wV - 0.26); espejo.rotation.y = Math.PI / 2; g.add(espejo);
  const wW = anchoInterior(3.0, 0.2);
  const taza = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.14, 0.4, 24), M.ceramica);
  taza.scale.set(1, 1, 0.8); taza.position.set(3.0, Y_VESTIBULO + 0.2, wW - 0.35); g.add(taza);
  g.add(caja(M.ceramica, 3.12, 3.28, Y_VESTIBULO + 0.3, Y_VESTIBULO + 0.7, wW - 0.55, wW - 0.15, 0.03));

  // Vestíbulo: armario alto a babor.
  const wA = anchoInterior(2.3, Y_VESTIBULO + 0.02);
  g.add(caja(M.roble, 2.3, X_ARMADOR - 0.02, Y_VESTIBULO, 1.95, -wA + 0.05, -0.75));
  g.add(caja(M.inox, 2.28, 2.3, 0.8, 1.2, -0.95, -0.93));

  // Camarote de armador: cama de isla que se estrecha hacia proa, mesillas y armarios.
  const yBase = Y_ARMADOR + 0.33, wCama = x => Math.min(0.8, anchoInterior(x, yBase) - 0.28);
  const cama = [];
  for (let i = 0; i <= 12; i++) { const x = lerp(3.95, 5.95, i / 12); cama.push({ x, z: -wCama(x) }); }
  for (let i = 12; i >= 0; i--) { const x = lerp(3.95, 5.95, i / 12); cama.push({ x, z: wCama(x) }); }
  g.add(new THREE.Mesh(losa(cama, Y_ARMADOR, yBase - Y_ARMADOR, 0), M.roble));
  g.add(new THREE.Mesh(losa(cama.map(p => ({ x: p.x, z: p.z * 0.97 })), yBase, 0.22, 0.05), M.lino));
  g.add(new THREE.Mesh(losa(cama.filter(p => p.x < 4.6), yBase + 0.17, 0.08, 0.03), M.tapizAcento)); // manta
  for (const z of [-0.35, 0.35]) g.add(caja(M.lino, 5.35, 5.7, yBase + 0.2, yBase + 0.33, z - 0.25, z + 0.25, 0.06));
  g.add(caja(M.tapiz, 5.95, 6.12, yBase + 0.1, yBase + 0.75, -0.45, 0.45, 0.05));   // cabecero
  for (const lado of [-1, 1]) {
    const repisa = [];
    for (let i = 0; i <= 10; i++) { const x = lerp(4.3, 5.7, i / 10); repisa.push({ x, z: lado * anchoInterior(x, 0.6) }); }
    for (let i = 10; i >= 0; i--) { const x = lerp(4.3, 5.7, i / 10); repisa.push({ x, z: lado * (anchoInterior(x, 0.6) - 0.26) }); }
    g.add(new THREE.Mesh(losa(repisa, 0.57, 0.05, 0), M.roble));
    const wa = anchoInterior(3.85, Y_ARMADOR + 0.02);
    g.add(caja(M.roble, X_ARMADOR + 0.02, 3.85, Y_ARMADOR, PROA_HUECO.suelo - 0.02,
      lado > 0 ? 0.5 : -wa, lado > 0 ? wa : -0.5));
  }
  const tecnico = new THREE.MeshStandardMaterial({ color: 0x8d9296, roughness: 0.8 });
  g.add(new THREE.Mesh(plano(contornoCubierta(X_ESPEJO, X_COMEDOR, -0.2), -0.2), tecnico));
  for (const z of MOTORES_Z) {
    // Los de fuera van más altos: ahí el fondo en V ya ha subido.
    const yBajo = Math.abs(z) > 1 ? 0.0 : -0.2;
    g.add(caja(M.motor, -5.25, -4.2, yBajo, 0.2, z - 0.24, z + 0.24, 0.06));      // carcasa baja
    g.add(caja(M.motor, -5.35, -4.15, 0.2, 1.25, z - 0.28, z + 0.28, 0.15));        // capota
    g.add(caja(M.inox, -4.16, -4.14, 0.9, 0.98, z - 0.18, z + 0.18));
  }
  for (const z of [-1.0, 1.0]) g.add(caja(M.inox, -3.7, -1.9, -0.2, 0.5, z - 0.45, z + 0.45, 0.08));   // tanques
  return g;
}

/* ===================== Herrajes, ancla y luces ===================== */
function crearHerrajes(M) {
  const g = new THREE.Group(); g.name = 'yate_herrajes';
  // Cornamusas en la regala.
  for (const x of [-5.2, -2.0, 2.9, 6.3]) for (const lado of [-1, 1]) {
    const s = sDeX(x), y = regalaY(x), z = lado * (regalaZ(s) - (x > X_PROA ? 0.14 : 0.05));
    g.add(caja(M.inox, x - 0.12, x + 0.12, y, y + 0.035, z - 0.02, z + 0.02, 0.01));
    g.add(caja(M.inox, x - 0.03, x + 0.03, y, y + 0.03, z - 0.02, z + 0.02));
  }
  // Tapa del pozo del ancla y escotillas de proa.
  g.add(new THREE.Mesh(plano(rectRedondeado(6.35, 6.85, 0.3, 0.25, 0.05, 0.05), regalaY(6.6) + 0.01), M.negro));
  // Molinete del ancla junto a la tapa del pozo.
  const molinete = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.1, 0.12, 20), M.inox);
  molinete.position.set(6.2, regalaY(6.2) + 0.06, 0); g.add(molinete);
  g.add(caja(M.inox, 6.9, 7.3, regalaY(7.0) + 0.004, regalaY(7.0) + 0.02, -0.05, 0.05));   // guía de cadena
  // Luz de tope blanca sobre el mástil del radar.
  const yT = Y_TECHO + 0.284;
  g.add(barra(V(-3.9, yT, 0), V(-3.9, yT + 0.75, 0), 0.03, 0.03, M.negro));
  const tope = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.08, 12), M.led);
  tope.position.set(-3.9, yT + 0.79, 0); g.add(tope);
  // Ancla con su soporte, asomando por la roda.
  const yA = 2.1, xR = X_RODA + LANZAMIENTO_RODA * yA / 2.36;
  g.add(caja(M.negro, xR - 0.4, xR + 0.35, yA - 0.05, yA + 0.05, -0.07, 0.07, 0.02));
  g.add(barra(V(xR + 0.3, yA - 0.02, 0), V(xR + 0.62, yA - 0.28, 0), 0.06, 0.05, M.negro));
  const una = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.34, 4), M.negro);
  una.position.set(xR + 0.66, yA - 0.38, 0); una.rotation.z = Math.PI * 0.8; una.scale.z = 0.5;
  g.add(una);
  // Luces de navegación.
  for (const lado of [-1, 1]) {
    const x = 1.2, z = lado * (W_TIMONERA + 0.01);
    g.add(caja(lado < 0 ? M.rojo : M.verde, x - 0.08, x + 0.08, 2.0, 2.04, z - 0.01, z + 0.01));
  }
  return g;
}

/* ===================== Fuerabordas escondidos ===================== */
// Los motores van dentro del casco bajo el solárium; solo asoman las colas.
function crearColas(M) {
  const g = new THREE.Group(); g.name = 'yate_colas_motor';
  for (const z of MOTORES_Z) {
    const x = -4.65;
    const pierna = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.07, 0.75, 20), M.motor);
    pierna.scale.set(2.4, 1, 0.55); pierna.position.set(x, -0.475, z); g.add(pierna);
    g.add(caja(M.motor, x - 0.35, x + 0.2, -0.62, -0.6, z - 0.16, z + 0.16));
    const torpedo = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.38, 6, 16), M.motor);
    torpedo.rotation.z = Math.PI / 2; torpedo.position.set(x, -0.8, z); g.add(torpedo);
    g.add(caja(M.motor, x - 0.12, x + 0.08, -0.97, -0.84, z - 0.015, z + 0.015));
    const buje = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.03, 0.14, 12), M.inox);
    buje.rotation.z = Math.PI / 2; buje.position.set(x - 0.34, -0.8, z); g.add(buje);
    for (let k = 0; k < 3; k++) {
      const pala = new THREE.Mesh(new THREE.CircleGeometry(0.11, 16), M.inox);
      pala.scale.set(0.5, 1, 1);
      const a = k * Math.PI * 2 / 3;
      pala.position.set(x - 0.33, -0.8 + 0.12 * Math.cos(a), z + 0.12 * Math.sin(a));
      pala.rotation.set(a, Math.PI / 2 + 0.5, 0, 'XYZ');
      g.add(pala);
    }
  }
  return g;
}

/* ===================== Ensamblado ===================== */
export function crearYateD50({ colorCasco = '#f1f0ec' } = {}) {
  const M = crearMateriales(colorCasco);
  const yate = new THREE.Group();
  yate.name = 'yate_d50_coupe';
  const techo = crearTecho(M);
  const partes = {
    casco: crearCasco(M), cubiertas: crearCubiertas(M), timonera: crearTimonera(M), salon: crearSalon(M),
    techo, muebles: crearMuebles(M), herrajes: crearHerrajes(M), interior: crearInterior(M), colas: crearColas(M),
  };
  yate.add(...Object.values(partes));
  yate.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  yate.userData.materiales = M;
  yate.userData.eslora = 14.9;
  yate.userData.manga = 4.4;
  const bandera = techo.userData.bandera, base = bandera.userData.base;
  // Corte para ver dentro: 'Timonera' quita techo y cristales; 'Camarotes' deja solo el casco
  // y la cubierta inferior.
  const OCULTAS = { Exterior: [], Timonera: ['techo', 'timonera'],
    Camarotes: ['techo', 'timonera', 'salon', 'cubiertas', 'muebles', 'herrajes'] };
  yate.userData.ponCorte = nivel => {
    for (const [nombre, parte] of Object.entries(partes)) parte.visible = !OCULTAS[nivel].includes(nombre);
  };
  yate.userData.actualiza = t => {
    const pa = bandera.geometry.attributes.position;
    for (let i = 0; i < pa.count; i++) {
      const x = base[i * 3], y = base[i * 3 + 1];
      pa.setZ(i, 0.05 * Math.sin(7 * x + 6 * t + y * 2) * (-x / 0.6));
    }
    pa.needsUpdate = true;
    bandera.geometry.computeVertexNormals();
  };
  return yate;
}

// Plano de formas, para quien necesite la forma del casco sin la malla (el mar la hornea
// para sus shaders). Mismo marco que el modelo: x hacia proa, y = 0 en la flotación.
// helices: centro de la hélice de cada cola (buje a x − 0.33 de la pierna, y = −0.8).
export const formasD50 = { xEspejo: X_ESPEJO, xRoda: X_RODA, xBase, quillaY, regalaY, costadoZ,
  helices: MOTORES_Z.map(z => [-4.98, -0.8, z]) };
