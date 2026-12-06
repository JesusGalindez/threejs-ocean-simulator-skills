---
name: oceano-realista
description: Cómo se hace el mar realista de oceano-fft-threejs.html - oleaje espectral de Tessendorf con FFT en GPU, espectro de Elfouhaily en tres cascadas, malla proyectada, rugosidad por varianza de pendiente, Fresnel exacto, absorción de Jerlov, espuma por jacobiano calibrada con Monahan, rachas, lluvia, bruma y vista submarina. Úsala al tocar el oleaje, el color o el brillo del agua, la espuma, el rendimiento del mar, o para montar un océano así en otro proyecto three.js/WebGL2.
---

# Océano realista (Tessendorf en GPU)

Referencia viva: `oceano-fft-threejs.html`, un solo HTML para CodePen (three 0.160 por
importmap, WebGL2 con render targets flotantes). Documento de diseño con historia y
verificaciones: `docs/mejoras-oceano.md` (parte de su texto es anterior a lo que hay ahora;
manda el código). Busca por nombre: `H0_FRAG`, `SPECTRUM_FRAG`, `FFT_STOCKHAM_FRAG`,
`ASSEMBLE_FRAG`, `DERIV_MRT_FRAG`, `WATER_VERT`, `WATER_FRAG`, `MALLA`, `JERLOV`,
`estimateHs`, `nucleoElfouhaily`, `CALIDADES`, `PRESETS`, `controlResolucion`,
`creaBloomDual`, `SALIDA_SHADER`, `horneaCausticas`.

## 1. El oleaje: IFFT espectral, no Gerstner

```
h(x,t) = Σ_k ĥ(k,t) e^{ik·x}              ĥ(k,t) = ĥ0(k)e^{iωt} + ĥ0*(−k)e^{−iωt}
ω(k)   = √(g|k| tanh(|k|D))              D(x,t) = Σ −i(k/|k|) ĥ(k,t) e^{ik·x}
```

Cinco pasos por cascada, todos en GPU sobre un quad:
1. `H0_FRAG` — ĥ0(k) y conj(ĥ0(−k)) con gaussianas Box-Muller sobre hash.
2. `SPECTRUM_FRAG` — evolución y empaquetado: dos campos reales hermíticos en una sola
   IFFT compleja (ĥ + i·D̂x, y D̂z).
3. `FFT_STOCKHAM_FRAG` — **IFFT Stockham auto-sort radix-4** (+ etapa inicial radix-2 si
   `log2(N)` es impar): 8 pasadas en vez de 16 para `N = 256`, sin textura de mariposas
   ni bit-reversal (compartida con `simLocal` en versión 1-complejo `FFT_STOCKHAM_RG_FRAG`).
4. `ASSEMBLE_FRAG` — permutación (−1)^(x+y), choppiness, divide `GAIN`, escribiendo por
   ping-pong sobre `c.disp` / `c.dispPrev` (sin pasada de copia).
5. `DERIV_MRT_FRAG` — **una sola pasada MRT** (`WebGLMultipleRenderTargets`, `count: 2`)
   que escribe simultáneamente normales/espuma/J (`texture[0]`) y momentos LEAN + espuma²
   (`texture[1]`) compartiendo las 4 lecturas de `uDisp`.

**Tres cascadas** (parches de 1200, 180 y 30 m) que se reparten el espectro en bandas
**sin solaparse**: eso borra el patrón repetido de un parche. No las solapes.

Detalles que rompen todo si se tocan:
- `GAIN = 100` mantiene los coeficientes fuera del rango subnormal de half-float.
- La fila de Nyquist se anula en `H0_FRAG`: sin pareja −n rompe la simetría hermítica.
- `estimateHs()` en JS replica término a término el espectro del shader
  (`nucleoElfouhaily`). Si cambias uno sin el otro, el Hs del HUD miente.

## 2. El espectro

- **Elfouhaily 1997** unificado (onda larga + capilar), con dispersión direccional
  cuya mezcla a isótropo la gobierna su Δ(k). Sustituyó a Phillips.
- `contraviento` atenúa las olas contra el viento (~0.74 del Hs de mar desarrollado).
- **Mar de fondo** (swell): banda gaussiana estrecha en |k| y en dirección, con ancho
  mínimo de ~1.3 celdas de la rejilla (un pico más fino que Δk se aliasea).
  Normalizado numéricamente: pides 3.2 m de Hs y mides 3.21.
- Profundidad finita en ω(k).

## 3. La superficie en pantalla

- **Malla proyectada** (`MALLA`: 400×200 = 80 000 vértices): rejilla regular en
  pantalla lanzada contra el plano del mar; los vértices están donde hay píxeles. El
  nivel de mip del desplazamiento iguala la celda de la malla al téxel.
- **BRDF GGX anisotrópico LEAN real** (texturas de momentos `uMom*` con la matriz de
  covarianza 2×2 completa `<sx²>, <sz²>, <sx·sz>` + anisotropía sub-malla de Cox & Munk
  58 % a favor del viento / 42 % transversal). Conserva la direccionalidad real del
  camino solar y arregla a la vez el centelleo lejano y el reflejo de espejo perfecto del
  horizonte.
- **Fresnel exacto** aire→agua (dieléctrico sin polarizar, n = 1.333), no Schlick.
- **Enmascaramiento de Smith + dispersión múltiple de microfacetas** (Turquin/Kulla-Conty):
  recupera el segundo rebote de luz difusa en laderas rugosas en vez de oscurecerlas.
- **SSS físico en crestas**: translucidez modulada por altura, plegado (`1 − J`) y
  transmisión espectral de Jerlov.
- Reflejo del cielo del mapa horneado (ver skill `cielo-y-nubes`) con mip según el
  lóbulo GGX. El sol va aparte como destello con su transmitancia (nube delante = sin
  destello).

## 4. El color del agua

- **Absorción de Jerlov** (`JERLOV`, tipos IB, II, III… y costeras): el azul sale de
  la física del agua, no de un selector RGB. La región elige tipo de agua.
- "La luz que sale del agua es la que entra": el cuerpo del agua es la luz que baja
  (sol + cielo) dispersada y atenuada, con compresión 0.35 de día. Así el mar visto
  desde arriba y desde abajo cuadran.
- Nube de burbujas turquesa bajo las cabrillas (funde la espuma con el mar).

## 5. Espuma

- Nace donde J baja del umbral (la ola se pliega), se acumula y se disipa en el
  tiempo; **se transporta con el agua** (advección), no queda pintada.
- **Cobertura calibrada con la ley de Monahan** (`uCoberturaW`): el umbral no es una
  perilla, sale de la curva medida con `arnes/mide-curva-espuma.mjs`. Rehazla si tocas
  generación, disipación, umbral o choppiness.
- **Encaje** (la espuma vieja se abre en encaje, no se desvanece en bloque) y **grano**
  de burbuja; a lo lejos se sustituye por su cobertura media (aliasea).
  Huecos de Voronoi con radio propio por celda (`bordeHueco`) y dos deformaciones del
  dominio (estirado con el viento y a la escala del hueco): con radios iguales salía piel
  de leopardo (círculos del mismo tamaño en filas). Borde en distancia absoluta con
  antialiasing por `fwidth` (`pixEnc`, fijado en main fuera de ramas): nítido de cerca y
  sin escaleras de lejos. Película de burbujas a parches dentro de los huecos. Cobertura
  media igualada a la anterior (±5 %) con una réplica en JS; cada escala de Voronoi
  cuesta ~1,5 ms al 72 % en una vista cercana de Temporal (una tercera de 20 cm costaba
  3 ms y se quitó).

## 6. Atmósfera sobre el agua

- **Rachas** (cat's paws): manchas de 50-300 m estiradas con el viento donde el rizado
  crece y el agua se ve más oscura y mate.
- **Lluvia**: anillos de impacto en celdas de ~45 cm (solo cerca, más allá son
  subpíxel) y trazos 3D.
- **Bruma salina**: capa de extinción compartida (`BRUMA_GLSL`) por agua, cúpula y
  lluvia; horizonte del mar y del cielo cuadran.
- **Sombra de nubes** desde su mapa 2D.

## 7. Bajo el agua

Decisión por píxel con el plano cercano (menisco de ~2 px al cruzar la superficie,
usando `uDisp0` y `uDisp1` para respetar el límite de 16 samplers de fragmento en WebGL2);
ventana de Snell (48.6°) con reflexión total fuera y dispersión cromática física en el
borde crítico (`nR=1.330, nG=1.333, nB=1.338`); **cáusticas fotónicas RGB** horneadas en
GPU (`causticasRT` 512² HalfFloat tileable: malla periódica de 128² quads en `[-0.14, 1.14]`
proyectada con `dFdx/dFdy` del cociente de áreas en 3 pasadas aditivas con distinto IOR,
solo activa cuando hay fondo visible o buceo y con fallback al laplaciano en calidad Baja);
rayos de luz integrados en 12 pasos con desfase fijo (`0.5`, sin ruido para evitar
tramado) leyendo la red fotónica; partículas submarinas (`particulasSub`) envueltas en
volumen toroidal alrededor de la cámara e iluminadas por las cáusticas y Beer-Lambert.

## 8. Post-proceso y HDR

Escena en HDR lineal sobre render target HalfFloat con MSAA 4; **bloom piramidal
Dual-Kawase** (`creaBloomDual`, 4 bajadas de 13 muestras con promedio ponderado de **Karis**
en la primera para eliminar *fireflies* especulares + 3 subidas tent 3×3, sustituyendo
`UnrealBloomPass` de 12 pasadas); pasada final propia (`salidaPass` / `SALIDA_SHADER`,
sustituye a `OutputPass` e integra el bloom sin pase extra) con curva tonal seleccionable
**AgX** (por defecto, desatura los brillos intensos hacia blanco sin virar a amarillo) o
**ACES**, *veiling glare* sutil de lente, aberración cromática radial (reforzada bajo el
agua), viñeta suave y micro-grano fílmico anti-banding. **No quites**
`#include <tonemapping_fragment>` ni `<colorspace_fragment>` de los materiales: three los
anula al pintar sobre un render target y sin composer hacen falta.

## 9. Rendimiento (medido en una Intel HD 6000)

- `CALIDADES`: Baja (FFT 128, sim local 128, sin reflejo ni sombra de barcos), Media
  (tope 30 fps, resolución dinámica, cielo 1024), Alta (cielo 2048, sin tope, MSAA,
  `encajeFino`, `reflejoCompleto`), Ultra (lo de Alta con FFT 512). Documentadas en el
  README (sección de calidad y GPU).
- **Calidad automática** (`autoCal`, `autoCalidad`, `terminaAutoCalidad`): mide 3 s a
  resolución completa con MSAA y sin tope (≥45 fps → prueba Alta; ≥55 en Alta → Ultra;
  <12 → Baja) y arranca la resolución dinámica en el nivel estimado (~45 % de coste
  fijo). `?calidad=` en la URL o el panel la fijan. Las copias de prueba del arnés la
  apagan (`genera-prueba.mjs`).
- `controlResolucion`: la resolución dinámica baja el render cuando el tiempo real por
  fotograma se pasa; se mide con tiempo real, no con el dt limitado. Calibra 20 s y luego
  sube solo con 20 s de margen; cada subida fallida duplica la espera (hasta 120 s);
  baja con dos segundos malos. Antes oscilaba cada ~5 s: cada cambio se ve.
- El MSAA era el gasto individual mayor, por encima del bloom.
- Perfil y banco: `arnes/perfil-pasadas.mjs` (ms por pasada) y el banco del shader del
  agua (pinta solo el agua N veces y compara variantes del texto del shader en pares,
  base–variante–base; ver `docs/plan-rendimiento.md`, F3). Sin pares, el reloj de la GPU
  mueve la base ±30 % y todo parece ahorrar.
- El agua no tiene un punto caliente: ~10 ms al 72 % en Brisa repartidos. Lo que se hizo
  (resultado idéntico): no leer cascadas donde su peso ya es 0 (`vDist`), no calcular el
  grano ni vetas de Langmuir donde no hay espuma ni estela, no leer los 4 vecinos de
  `gradAire` cuando `aire ≤ 0.015`, medias globales del mip 1×1 (`vMedEsp`, `vMedEsp2`)
  leídas en `WATER_VERT` (ahorra 6 `textureLod` por píxel), `luzSol` del sol una vez,
  media del cielo con `cieloMedioMapa()` y bruma con `colorBrumaCon`, rachas por vértice
  (`RACHA_GLSL`, `vMssRacha`).

## Errores que ya cometimos (no repetir)

- Validar solo en SwiftShader (0.85 fps): nada de centelleo, bloom ni deriva se vio
  hasta abrirlo en GPU real.
- Solapar cascadas "para suavizar": vuelve el patrón repetido.
- Tocar el espectro del shader sin `estimateHs`.
- Umbral de espuma relativo a secas: con viento flojo toda la estela salía blanca.

## Cómo verificar

- Numérico en Node: `arnes/valida-elfouhaily.mjs`; varianza real del campo frente a
  `estimateHs`: `arnes/verifica-espectro.mjs` (promediar varias semillas: a viento alto
  una sola se desvía ~15 %).
- Espuma: `arnes/verifica-espuma.mjs` (Monahan), `arnes/mide-curva-espuma.mjs`.
- Visual y fps en GPU real: `arnes/safari-sonda.mjs` (ver `arnes/LEEME.md`). Para coste,
  A/B alternando versiones: el Mac se calienta y un A/B seguido miente (±30-40 %).
