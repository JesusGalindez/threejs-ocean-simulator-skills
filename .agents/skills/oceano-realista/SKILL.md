---
name: oceano-realista
description: Cómo se hace el mar realista de oceano-fft-threejs.html - oleaje espectral de Tessendorf con FFT en GPU, espectro de Elfouhaily en tres cascadas, malla proyectada, rugosidad por varianza de pendiente, Fresnel exacto, absorción de Jerlov, espuma por jacobiano calibrada con Monahan, rachas, lluvia, bruma y vista submarina. Úsala al tocar el oleaje, el color o el brillo del agua, la espuma, el rendimiento del mar, o para montar un océano así en otro proyecto three.js/WebGL2.
---

# Océano realista (Tessendorf en GPU)

Referencia viva: `oceano-fft-threejs.html`, un solo HTML para CodePen (three 0.160 por
importmap, WebGL2 con render targets flotantes). Documento de diseño con historia y
verificaciones: `docs/mejoras-oceano.md` (parte de su texto es anterior a lo que hay ahora;
manda el código). Busca por nombre: `H0_FRAG`, `SPECTRUM_FRAG`, `BUTTERFLY_FRAG`,
`ASSEMBLE_FRAG`, `DERIV_FRAG`, `WATER_VERT`, `WATER_FRAG`, `MALLA`, `JERLOV`,
`estimateHs`, `nucleoElfouhaily`, `CALIDADES`, `PRESETS`, `controlResolucion`.

## 1. El oleaje: IFFT espectral, no Gerstner

```
h(x,t) = Σ_k ĥ(k,t) e^{ik·x}              ĥ(k,t) = ĥ0(k)e^{iωt} + ĥ0*(−k)e^{−iωt}
ω(k)   = √(g|k| tanh(|k|D))              D(x,t) = Σ −i(k/|k|) ĥ(k,t) e^{ik·x}
```

Cinco pasadas por cascada, todas en GPU sobre un quad:
1. `H0_FRAG` — ĥ0(k) y conj(ĥ0(−k)) con gaussianas Box-Muller sobre hash.
2. `SPECTRUM_FRAG` — evolución y empaquetado: dos campos reales hermíticos en una sola
   IFFT compleja (ĥ + i·D̂x, y D̂z).
3. `BUTTERFLY_FRAG` — 2·log2(N) pasadas Cooley-Tukey con tabla de twiddles en textura.
4. `ASSEMBLE_FRAG` — permutación (−1)^(x+y), choppiness, divide `GAIN`.
5. `DERIV_FRAG` — pendientes, jacobiano J y espuma acumulada (ping-pong).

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
- **Rugosidad por varianza de pendiente** (texturas de momentos `uMom*`, filtrado tipo
  LEAN: α'² = α² + 2σ² por eje). Arregla a la vez el centelleo lejano y el reflejo de
  espejo perfecto del horizonte. La rugosidad "por distancia" era un apaño sin física.
- **Fresnel exacto** aire→agua (dieléctrico sin polarizar, n = 1.333), no Schlick.
- **Enmascaramiento de Smith** sobre el término de entorno.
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

Decisión por píxel con el plano cercano (menisco de ~2 px al cruzar la superficie);
ventana de Snell (48.6°) con reflexión total fuera; cáusticas por el laplaciano de las
pendientes con mip que crece con la profundidad (el sol mide 0.53°); rayos de luz
integrados en 10 pasos con desfase fijo (uno aleatorio salía granulado).

## 8. Post-proceso y HDR

Escena en HDR lineal sobre render target HalfFloat con MSAA 4; `UnrealBloomPass` con el
umbral dividido por la exposición (el cielo lineal llega a 11: con umbral lineal
florecía entero); ACES una sola vez en `OutputPass`. **No quites**
`#include <tonemapping_fragment>` ni `<colorspace_fragment>` de los materiales: three
los anula al pintar sobre un render target y sin composer hacen falta.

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
  grano donde su mezcla es 0, `luzSol` del sol una vez (el compilador no la
  reaprovechaba), media del cielo con `cieloMedioMapa()` y bruma con `colorBrumaCon`
  (valores por fotograma pasados, no recalculados), rachas por vértice (`RACHA_GLSL`,
  `vMssRacha`).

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
