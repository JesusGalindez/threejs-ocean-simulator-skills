---
name: cielo-y-nubes
description: Cómo construir un cielo físico con nubes volumétricas creíbles (cúmulos individuales, estratocúmulos, altocúmulos, cirros, bancos en el horizonte) horneado a un mapa que comparten la cúpula y el reflejo del mar, en three.js/WebGL2. Úsala al crear o retocar cielo, atmósfera, puesta de sol, noche, nubes, su sombra sobre el mar o los tipos de cielo de oceano-fft-threejs.html, o para portar este cielo a otro proyecto.
---

# Cielo físico y nubes volumétricas

Referencia viva: `oceano-fft-threejs.html`. Busca por nombre (las líneas cambian):
`ATMOS_GLSL`, `SKY_GLSL`, `SKY_SAMPLE`, `CELDA_NUBE`, `texturaWorley`, `makeSkyRT`,
`TIPOS_CIELO`, `REGIONES`, `aplicaCielo`, `SOMBRA_RADIO`, `BANDAS_CIELO`.

## La idea que lo sostiene todo

**El cielo no se evalúa por píxel: se hornea a un mapa y todo lo lee de ahí.**
Cúpula, reflejo del agua, entorno de los barcos (cubo + PMREM) y lluvia muestrean el
mismo mapa. Así el mar refleja exactamente el cielo que ves y la atmósfera cara
(dispersión integrada, nubes con raymarching) se paga una vez, no millones de veces.

- Mapa equirrectangular HalfFloat con `v = sqrt(dir.y)`: concentra resolución en el
  horizonte, que es donde se mira. RGB = radiancia, A = transmitancia (tapa el
  destello del sol cuando hay nube delante).
- 1024 en Media, 2048 en Alta/Ultra. Un mapa rápido de 512 se muestra mientras el
  grande se reconstruye.
- Las nubes derivan: se rehornea el mapa por bandas de filas (`BANDAS_CIELO`), una
  vuelta cada `PERIODO_CIELO` (3,2 s en Media); si cambia un parámetro, horneado entero
  de golpe (firma `skySig`). La deriva del horneado queda fija en cada vuelta y la
  consulta (`skyUv`) reproyecta el mapa a la deriva actual (`uReproyVista`,
  `reproyNube`): las nubes se mueven continuas aunque el mapa se rehaga poco. Con
  0,8 s las bandas eran el 17 % de la GPU.
- El horneado se ancla en coordenadas de mundo (`uCieloOrigen`): al mover la cámara
  hay paralaje; relativo a la cámara, el cielo viajaba con ella.
- Al reflejar, el nivel de mip iguala el lóbulo GGX al tamaño angular del téxel; en la
  costura u=0/1 se usa nivel fijo (si no, línea vertical en el cielo).

## Atmósfera (no Preetham)

Preetham solo vale con el sol alto: el crepúsculo salía sepia y no había sombra de la
Tierra. Modelo físico en km, Tierra esférica de 6371 km con 60 km de aire:

| Componente | Coeficiente al nivel del mar | Escala | Notas |
|---|---|---|---|
| Rayleigh | β = (5.8, 13.6, 33.1)·10⁻³ /km | 8 km | `uRayleigh` 2.2 estándar |
| Mie | 4·10⁻³ /km | 1.2 km | albedo 0.9, turbidez 4.5 estándar (2.4-4 claro, 8-12 bruma) |
| Ozono | absorbe (0.65, 1.88, 0.085)·10⁻³ /km | capa triangular a 25 km | mantiene azul el crepúsculo (Chappuis) |

- Espesor óptico con la función de Chapman (aprox. de Schüler 2012). Transmitancia al
  sol con sombra de la Tierra suavizada lo que mide el disco (0.53°): una nube a 2 km
  sigue al sol cuando en el mar ya se puso.
- Dispersión simple integrada (16 pasos, densos cerca del suelo) + un término de
  múltiple isótropo con la luz de un sol algo más alto; sin él el horizonte y el
  crepúsculo quedan vacíos.
- Unidades: la luz del sol va como E/π (`luzSol`), las mismas unidades que el cielo
  horneado; `LUZ_K = 8` fija la razón sol/cielo (~9 a mediodía). `CIELO_K = 15`: con 50
  el azul salía lechoso y los cúmulos sin contraste.
- Noche: la luna es el mismo espectro ×1/400 000; tinte azul y desaturado (Purkinje);
  el cielo de luna ×0.04 del de día.

## Nubes: individuos, no un campo de ruido

Un campo de ruido extruido da aletas, tiendas y bloques por mucho que se retoque. Lo
que funcionó:

1. **Cúmulos individuales en celdas** (`CELDA_NUBE = 4200` m). Cada celda puede tener
   una nube; una segunda rejilla desplazada media celda se suma con cobertura > 0.25
   para que se toquen y agrupen. Todo cabe en su celda: una celda por muestra.
2. **Racimo de térmicas en tres niveles**: 3 burbujas anchas y bajas (base plana), 4
   medianas asimétricas en los hombros, 3 pequeñas arriba corridas a sotavento. Tamaños
   por ley de potencias (una o dos dominan). Azar con secuencias de Weyl, no `sin()`
   (era el grueso del coste). Torres: corona de 3 burbujas grandes arriba.
3. **Cizalladura**: la cima se adelanta a sotavento un 30 % de la altura. Derechos
   parecían algodón pegado.
4. **Agrupación**: un campo lento decide la probabilidad de nube por zona (claros
   amplios y grupos), tamaños variados; con cobertura alta se aplastan en
   estratocúmulos.
5. **Worley 3D invertido** (textura 64³ precalculada, `texturaWorley`) para el borde en
   coliflor; el ruido de valor daba bultos blandos. Una lectura filtrada en vez de 27
   celdas por paso.
6. **Erosión** en dos octavas (300 y 140 m), más arriba que abajo (base plana, cima
   abullonada). Cada octava se apaga cuando su tamaño baja de ~2 téxeles del mapa; si
   no, rayas verticales en las paredes lejanas.
7. **Borde neto**: la nube acaba de golpe; con densidad lineal, algodón difuminado.

Otras capas:
- **Estratocúmulos**: Worley *sin invertir* en planta, estirado a lo largo del viento
  (rollos de 1-2 km) con huecos; umbrales medidos sobre su distribución (mediana 0.52).
- **Altocúmulos**: capa fina a ~2.3× la altura de los cúmulos, bolitas en bancos; se
  encienden de naranja por debajo con el sol bajo.
- **Cirros**: velo alto con fibras curvadas (deformación de dominio) y mechones; rectas
  paralelas se veían como abanicos por la perspectiva.
- **Bancos del horizonte**: capa 2D a 50-150 km, entre 0.3° y 3°, con techo de brillo
  (≤ 1.15 × el cielo de detrás) para que no vuelva la franja blanca.

## Luz de las nubes

- Dos muestras hacia el sol (180 y 600 m); la primera con la erosión 3D (si no, sombra
  propia rayada en vertical).
- Fase de Henyey-Greenstein de tres lóbulos (adelante, atrás y aureola estrecha `g=0.95`
  para el borde plateado) + iridiscencia sutil por difracción en bordes delgados cerca
  del sol (3°–24°).
- Dispersión múltiple hacia delante (Wrenninge): segunda octava con extinción reducida;
  sin ella las nubes eran grises por dentro.
- Efecto polvo (bordes finos de cara al sol más oscuros): da el relieve.
- La múltiple neutraliza el color del sol bajo: base gris, no marrón. Base 2-3× más
  oscura que la cima (primer 20 % de altura) y un poco de luz azulada del mar.
- Lejos, la capa se funde con el aspecto medio de la capa, no con el cielo despejado,
  y se aclara: a 30-60 km el mar real tiene el horizonte limpio.

## Raymarching sin bandas ni rayas

- Desfase por **téxel** con la secuencia R2 (Roberts), más desfase dorado por horneado.
  Un desfase derivado de la dirección daba rayas verticales cerca del horizonte.
- Tramo recorrido acotado: de canto la capa mide decenas de km; con paso de ~800 m a
  ras de horizonte las paredes salían granuladas.

## Sombra de nubes sobre el mar

Mapa 2D de 512² en una ventana de ±2 km (`SOMBRA_RADIO`) anclada donde se horneó, con
la misma cobertura que las nubes (la sombra coincide). Se rehornea con el cielo y
cuando la cámara se aleja más de ¼ del radio.

## Tipos de cielo y regiones

`TIPOS_CIELO` solo fija parámetros de nubes (cobertura, cirros, medias, tamaño,
desarrollo, espesor, densidad, estrato, bancos); `REGIONES` pone encima altura de
condensación (700 m trópico, 1200 templado, 800 subpolar), desarrollo, turbidez y tipo
de agua. Añadir un tipo = una fila en la tabla, sin tocar shaders.

## Errores que ya cometimos (no repetir)

- Plano de nubes con ruido proyectado: rayas en el horizonte, sin caras ni bases.
- Cinco octavas en la cobertura extruida: rayas verticales en las paredes. Tres bastan.
- Cima con `√b` sin saturar: tiendas de campaña. Saturar a 0.45 da meseta y cúpula.
- Nubes lejanas sumadas de canto: muro blanco que el mar reflejaba como un lago.
- Escalar todo por la exposición para la noche: no cambia nada; hay que escalar la luz.

## Cómo verificar

- Siempre en GPU real (Safari en este Mac; Chrome automatizado cae a veces en
  SwiftShader): `node arnes/safari-sonda.mjs escenas.json` con capturas por tipo de
  cielo y hora (mediodía, atardecer, noche).
- Coste de horneado y deriva: `arnes/mide-nubes.mjs`, `arnes/mira-nubes.mjs`.
- Mirar siempre: horizonte (franjas, muros), paredes lejanas (rayas verticales), bases
  (color) y la costura del mapa.
