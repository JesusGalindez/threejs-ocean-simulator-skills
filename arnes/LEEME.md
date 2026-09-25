# Arnés de verificación (§5 de `docs/mejoras-oceano.md`)

Scripts Playwright + Node usados para verificar `oceano-fft-threejs.html`.
El original **nunca** se modifica: `genera-prueba.mjs` genera una copia en
`/tmp` con ganchos de depuración (`__apply`, `__rebuild`, `__hs`,
`__varianza`, `__jacobiano`, `__cielo`, `__altura`, `__flota`,
`__costeCielo`, `__pasoNube`) y las baterías trabajan sobre la copia.

## Requisitos

- Node + `npm install` aquí dentro (`playwright-core`).
- Google Chrome en `/Applications/Google Chrome.app`.
- Servir el HTML no hace falta: cada script levanta su propio servidor local.

## Uso típico

```bash
node genera-prueba.mjs /tmp/oceano-prueba.html   # copia con ganchos
node bateria.mjs                                 # batería §5.3 completa
```

## Scripts

- `genera-prueba.mjs` — genera la copia de prueba. Falla si el original ya trae ganchos.
  Apaga la calidad automática (`autoCal.fase = -1`): las pruebas fijan su calidad.
- `bateria.mjs`, `bateria2.mjs` — batería §5.3 (arranque, reconstrucción, extremos, Hs, swell, tecla H, preajustes, coste).
- `valida-elfouhaily.mjs` — validación numérica del espectro en Node (§5.1).
- `coste-base.mjs`, `caza-factor2.mjs`, `prueba-2min.mjs`, `gpudiag.mjs`, `arnes.mjs`, `arnes2.mjs`, `arnes3.mjs` — mediciones de coste y diagnóstico GPU.
- `verifica-pesos.mjs` — el cambio de preajuste restaura pesos (quirk §2 del cierre).
- `verifica-rocio.mjs`, `mira-rocio.mjs` — A/B del rocío (§4.5).
- `mide-labio.mjs` — estadística de J y A/B del labio (§4.4).
- `calibra-altura.mjs`, `visual-flota.mjs`, `caza-estela.mjs`, `caza-estela2.mjs`, `batt46.mjs` — §4.6 (CPU vs GPU, movimiento, estela, batería).
- `mide-nubes.mjs`, `mira-nubes.mjs` — coste de rehorneado y deriva a 60 fps (§4.2).
- `final-check.mjs` — A/B labio+rocío y batería corta (cierre 4.4/4.5).
- `verifica-bloque13.mjs` — arranque, reconstrucción y cambio de resolución de
  cielo tras el bloque 1-3 (mipmaps del cielo, Smith en el entorno, LOD de malla).
- `ab-bloque13.mjs` — A/B con capturas y contador propio de fotogramas entre dos
  copias del HTML. Uso: `node ab-bloque13.mjs <antes.html> <despues.html>`.
  Inyecta sus propios ganchos, así que sirve contra cualquier copia, no solo la de
  `genera-prueba.mjs`.
- `verifica-espectro.mjs` — restricción 5: compara `estimateHs` (JS) con la varianza
  real del campo en GPU. Ojo: a viento alto y con swell estrecho el parche tiene pocos
  modos efectivos (12 a viento 30) y una sola semilla se desvía ~15 %; comparar medias
  sobre varias semillas, no valores sueltos.
- `verifica-espuma.mjs` — cobertura de espuma medida frente a la ley de Monahan.
- `mide-curva-espuma.mjs` — función cuantil del campo de espuma: para una lista de
  coberturas objetivo devuelve el umbral relativo que las consigue. De aquí sale la
  tabla `UMBRAL_MONAHAN` del HTML. Rehazla si cambias generación, disipación, umbral
  de plegado o choppiness por defecto.
- `revista-visual.mjs` — barrido Calma/Brisa/Temporal con capturas (cierre artístico).
- `perfil-pasadas.mjs` (+ `perfil-pasadas.js`) — F0 de `docs/plan-rendimiento.md`: ms por
  pasada (FFT, simulación local, lectura de olas, reflejo, escena, bloom…) y p50/p95 del
  tiempo de fotograma, en Safari vía la sonda. Uso: `node perfil-pasadas.mjs [html] [segundos]`;
  JSON completo en `/tmp/perfil-pasadas.json`. Medir con la máquina descargada.
- `diag*.mjs` — diagnósticos puntuales de una sesión (histórico, no forman batería).
- `safari-mira.sh` — abre el original en Safari y captura (observación manual en GPU real).
- `safari-sonda.mjs` — sonda en GPU real sin safaridriver: abre en Safari una copia con
  ganchos que se configura sola, recorre una lista de escenas y devuelve por POST la
  captura del canvas, fotogramas contados con contador propio y errores de consola
  (incluidos shaders que no compilan). Uso: `node safari-sonda.mjs escenas.json [html] [prefijo]`;
  capturas en `/tmp/sonda-<prefijo>-<nombre>.png`. Admite otro HTML para A/B de coste
  (alternar versiones: el Mac se calienta y un A/B seguido miente). Puerto 8931.
  Cada escena admite `antes` (código tras aplicar `cfg`, antes de contar fotogramas) y
  `medir` (código tras la captura, va al informe). Con el Mac caliente los fps de una
  misma versión varían ±40 %: para coste fino, medir `sim.update` en bucle con una
  lectura de 1 téxel de por medio (ms por paso de simulación), alternando versiones.

- `incrusta-velero.mjs` — empaqueta el velero (`velero/src/boat/Boat.ts`, TypeScript)
  con esbuild y lo mete en el HTML entre `/* VELERO:INICIO */` y `/* VELERO:FIN */`,
  con three y sus addons como externos (usa la versión del importmap). El velero se
  edita en `velero/src` y se regenera con `node arnes/incrusta-velero.mjs`; el bloque
  del HTML no se toca a mano. Requiere `npm install` en `velero/` (trae esbuild con Vite).
- `incrusta-yate.mjs` — copia el yate D50 (`yate/d50.js`, JS legible, sin compilar) en el
  HTML entre `/* YATE:INICIO */` y `/* YATE:FIN */`, envuelto en una función que recibe
  THREE y RoundedBoxGeometry. Se edita `yate/d50.js` y se regenera con
  `node arnes/incrusta-yate.mjs`; el bloque del HTML no se toca a mano.
- `mide-fluido.sh` pone la lancha (`ponBarco('lancha')`) antes de medir: las pruebas
  físicas de Kelvin, ola a 20 m y transversales se calibraron con ella.

## Notas

- Las copias y capturas van a `/tmp` (efímeras). Puertos usados: 8901–8928.
- Los scripts asumen macOS y las rutas de este equipo; si los mueves, revisa
  `DIR`/`ORIG` en `genera-prueba.mjs` y la ruta de Chrome.

## Simulación local de interacción (dinámica de fluidos)

- `mide-fluido.sh` (+ `mide-fluido.js`, `escenas-fluido.json`) — pruebas físicas en Safari:
  ángulo de la estela por sectores de energía frente al Froude (`__kelvin`), ola a 20 m
  del casco (`__olaA20`), longitud de onda transversal frente a 2πV²/g (`__estela`),
  crestas de los anillos de la boya (`__caida`) y la misma caída a 60 y 25 fps (deben
  salir iguales: paso fijo). Referencias al 2026-09-23: crestas transversales 5–6 m a
  3 m/s (teoría 5.8), ángulo del máximo ≈ 10°/Fr por encima de Fr 0.6, ola a 20 m
  0.16 m a 7 m/s, paso de simulación ~2 ms en la Intel HD 6000.
  Fase 3 (corriente): `__remolino` (vorticidad tras arrastrar la boya en círculo: debe
  decaer de forma monótona, ~2.3 → 0.6 s⁻¹ en 10 s) y `__faseEspuma` (espuma uniforme
  transportada medio periodo sobre la estela de Kelvin: correlación con la altura
  ≈ +0.76; si sale negativa, el signo de la velocidad de las olas está al revés).

