# Plan de rendimiento

Objetivo: que **Media** mantenga 30 fps estables en la Intel HD 6000 con más
resolución que ahora (hoy no llega a 30 fps ni al 72 %), sin perder nada de lo que se
ve. Se mide en Safari con `arnes/safari-sonda.mjs`, alternando A/B (el Mac se calienta).

Marcas como en `mejoras-oceano.md`: `[VERIFICADO]`, `[SOSPECHA]` o `[NO PROBADO]`.

---

## 0. Lo que ya está hecho (no repetir)

Buena parte de los trucos clásicos ya están en el archivo:

| Truco | Dónde |
|---|---|
| Resolución dinámica (consolas de los 90) | `NIVELES_RES`, `controlResolucion` |
| Reflejo de objetos a media resolución | `reflRT` en `ajustaTamano` |
| Cielo horneado y rehecho por bandas, con acumulación temporal | `BANDAS_CIELO`, `reconCielo` |
| Cascadas a distinto ritmo (entrelazado temporal) | `INTERVALO_CASCADA = [0.1, 0.05, 0]` |
| Lectura GPU→CPU asíncrona (PBO + fence) cada 2 fotogramas | `muestreaOlasLocales` |
| Cubo de entorno cada 2 s; sombra de nubes a 12 Hz | `actualizaEntorno`, `bakeTimer` |
| Ramas de buceo y fondo compiladas solo si hacen falta | `defines` BUCEO / FONDO |
| Reflejo se salta si barco y boya están fuera de cámara | `reflejoVisible` |

Descartados: simulación local a 128 (ahorra ~2 ms y baja la ola de proa un 40 %).
No aplican aquí: lightmaps (el sol se mueve), impostores (solo hay dos objetos),
niebla para cortar distancia (el horizonte es infinito por diseño).

Consecuencia: lo que queda **no se puede adivinar**. Primero hay que medir.

---

## F0. Perfil por pasada (obligatorio antes de tocar nada)

Hoy solo se sabe `[VERIFICADO]` que el MSAA cuesta ~15 ms, que bajar a la mitad de
resolución ahorra ~13 ms y que el coste fijo ronda los 26 ms. No se sabe qué parte de esos
26 ms es FFT, simulación local, bandas de cielo, reflejo, agua o bloom.

- Envolver cada grupo de pasadas con `EXT_disjoint_timer_query_webgl2` (Chrome con GPU
  real; comprobar el renderer, que no sea SwiftShader): FFT por cascada, simulación local,
  banda de cielo, sombra, entorno, reflejo, escena principal (agua, cielo, barco),
  bloom y salida.
- Safari no tiene timer query: allí, A/B apagando cada pasada.
- Medir **p50 y p95 del tiempo de fotograma**, no solo la media de fps: los tirones
  cuentan igual que la media.
- Escenas: Brisa de tarde y Temporal, calidad Media, con y sin barco en pantalla.

**Hecho cuando:** hay una tabla de ms por pasada cuya suma cuadra con el fotograma
(±15 %). Con esa tabla se reordenan las fases siguientes: primero la que más pese.

### Resultado F0 (2026-09-24, Safari, HD 6000, carga < 6)

`[VERIFICADO]` con `arnes/perfil-pasadas.mjs`. `gl.finish()` no espera a la GPU en Safari;
se sincroniza leyendo un píxel. Al esperar tras cada sección la GPU baja de reloj y
todo sale ~2,3 veces más lento que en el fotograma real (perfil de 63 ms frente a
27 ms reales al 72 %): **valen las proporciones, no los ms absolutos**. Cada sección
lleva además ~0,5 ms fijos de la espera (`impactos`, que no hace nada en GPU, marca 0,5).

Sin instrumentar, Brisa: 17 fps a resolución completa con MSAA (p50 37 ms, p95 157) y
30 fps al 72 % (p50 27 ms, p95 63). Temporal al 72 %: 25 fps (p50 39, p95 75).

Reparto al 72 % (Media real), % del total instrumentado:

| Pasada | Brisa | Temporal | Nota |
|---|---|---|---|
| escena (agua, cielo, barco) | 24 % | 30 % | shader del agua → F3 |
| simulación local | 17 % | 20 % | paso fijo 1/30 s |
| bandas de cielo | 17 % | 7 % | 11 ms por banda en Brisa, 14-20 bandas/s |
| FFT | 10 % | 10 % | F2 rinde poco |
| bloom | 5 % | 5 % | a resolución completa 11 % |
| reflejo + sombra del barco | 7 % | 7 % | |
| lectura de olas | 2 % | 1,5 % | la CPU (`alturaOleajeCPU`) es 1,4 ms |
| entorno | 4 ms cada 2 s | | pico pequeño |

Conclusiones:
- **Nueva F-1 (antes que todo): ritmo del cielo.** `PERIODO_CIELO` = 0,8 s en Media: el
  cielo entero se rehace más de una vez por segundo aunque las nubes se muevan
  décimas de grado. Alargarlo a 3-4 s recorta ~4/5 de ese 17 %. Riesgo: el promedio
  temporal de las nubes converge más despacio tras un cambio; hay que mirarlo.
- **Simulación local** es la segunda partida: revisar cuántas pasadas hace por paso.
- **F1 y F2 bajan de prioridad**: bloom y FFT pesan poco al 72 %.
- La CPU de `frame()` es 21-32 ms por fotograma sin instrumentar y las secciones solo
  suman ~11: hay ~10 ms de JavaScript fuera de ellas (flotación, gotas, `muestreaAltura`
  de la cámara, uniforms). Medirlo con secciones solo de CPU.

### F-1 hecho: ritmo del cielo (2026-09-25, sin commit)

- `PERIODO_CIELO` 0.8 → 3.2 s en Media (`3.2 * f`, mínimo 1 s).
- La deriva del horneado queda fija durante una vuelta (`uCloudDrift` propio en
  `skyBakeMat`): todas las bandas de un mapa salen con las nubes en el mismo sitio.
- La consulta (`skyUv`, en `SKY_SAMPLE`) reproyecta el mapa a la deriva actual con
  `uReproyVista` y `reproyNube()` (en `COMMON`, compartida con el horneado).
- Mezcla de historia: media exacta en las primeras vueltas (1/2, 1/3…), luego 0.1.

`[VERIFICADO]` en Safari, alternando A/B:
- Bandas de cielo: 9,6-10 → 2,4-2,7 ms por fotograma en el perfil (del 18,6 % al 5 %).
- Reproyección: sin coste medible (tres rondas con y sin ella, «escena» igual).
- Saltos del cielo con las nubes a velocidad 6 (diferencia media entre fotogramas):
  antes el cielo estaba quieto y saltaba ~1,1 unas 9 veces en 10 s; ahora se mueve
  continuo (p50 0,05-0,08) y salta ~1,2 unas 2 veces en 10 s. Sin reproyección el salto
  sería 5,1. El resto del salto es de las capas altas (cirros), que derivan a otra
  velocidad angular que la capa de cúmulos con la que se reproyecta.
- **Los fps al 72 % no suben** (~28-33 antes y después). Al quitar trabajo de GPU las
  demás pasadas salen ~18 % más lentas en el perfil: `[SOSPECHA]` la GPU baja de reloj
  porque el fotograma lo limita la CPU (25-28 ms de `frame()` frente a 32-36 ms de
  intervalo). Falta el A/B a resolución completa (donde manda la GPU) con la máquina
  libre: la tanda del 2026-09-25 salió con Chrome reproduciendo vídeo.

### F-2 hecho: el fence de la lectura de olas (2026-09-25, sin commit)

CPU por función (con Chrome cerrado; Brisa al 72 % va a 36-39 fps): `muestreaOlasLocales`
se comía 10,7 ms por fotograma en Brisa y 17,9 en Temporal, todo en `gl.fenceSync()`
(14,4 ms de media, hasta 101 ms). En Safari `fenceSync` espera a que el proceso de GPU
procese todo lo encolado; a mitad del fotograma eso es casi todo el fotograma.
Arreglo: el fence se crea al empezar el fotograma siguiente (`creaFenceMuestreo`), con
la cola vacía. La lectura y su ritmo no cambian.

`[VERIFICADO]`:
- `fenceSync`: 14,4 → 0,05 ms por fotograma (pico 101 → 1 ms).
- CPU de `frame()`, p95: 55-87 → 20-23 ms. Sin picos de JavaScript.
- `mide-fluido.sh`: igual que antes (remolino 2,12 frente a 2,08, dentro del ruido).
- A/B largo al 72 %, cuatro pares alternados, original frente a cielo + fence:
  30,2 → 32,0 fps de media (+6 %; gana en 3 de 4 pares).

Lo que queda claro al medir la serie de fotogramas:
- **Manda la GPU, no la CPU** (la sospecha de F-1 era falsa): la mediana del intervalo
  engañaba. Los fotogramas que piden la lectura duran 33 ms y los demás 19 (al 72 %);
  a resolución completa 90 frente a 26, con uno de ~170 ms cada 4. Es el
  `readPixels` al PBO: Safari espera a la GPU en su proceso. Sin `readPixels` todos los
  fotogramas duran lo mismo y los fps no cambian: la lectura no quita rendimiento, lo
  reparte a golpes (ritmo desigual, se nota como tirón).

### Ritmo de la lectura: probado, sin arreglo que valga (2026-09-25)

Serie de fotogramas en Safari, Brisa. «Lectura / resto» = intervalo medio de los
fotogramas que piden la lectura frente a los demás.

| Variante | 72 % | Completa |
|---|---|---|
| actual (`readPixels` a PBO cada 2) | 38 fps · 30-33 / 19-23 ms | 17-18 fps · 86-90 / 26-29 ms |
| pedir al empezar el fotograma | 25 fps · peor | 15,5 fps |
| `readPixels` de RGBA8 en vez de float | 34 fps · 40 / 19 ms | 16,8 fps · igual |
| transform feedback + copia a buffer (sin `readPixels`) | 32,7 fps · 31,5 / 30,7 ms | 15,4 fps · 70 / 63 ms |
| sin `readPixels` (sin datos) | — | 16,2 fps · 64 / 62 ms |
| leer cada fotograma | 33-37 fps · sigue alternando | 17 fps |

`[VERIFICADO]` Safari espera a la GPU en cualquier `readPixels` a PBO, sea cual sea el
formato. Sin él el ritmo sale uniforme, pero la media baja un 10-15 %: la espera frena
a la CPU y evita que se adelante varios fotogramas a la GPU. Se deja como está.

La forma de tener ritmo uniforme sin perder media es F4.3: tope a 30 fps estables.
Al 72 % los fotogramas ya alternan 19 / 33 ms; con el tope todos durarían 33.

### Opciones de quitar reflejo y sombras (2026-09-25, sin commit)

Casillas «reflejo del barco» y «sombra del barco» en Flotación y estela; la sombra de
nubes a 0 deja de hornearse. `[VERIFICADO]` en Safari al 72 %, dos pares alternados:
43,2 → 44,2 y 38,0 → 39,3 fps con las tres apagadas (+3 %). Sin errores; el reflejo del
barco y de la boya desaparecen, lo demás igual.

### F4.3 hecho: tope de 30 fps (2026-09-25)

Casilla «tope 30 fps (ritmo estable)» en Escena; activada en Baja y Media. Con el tope,
la resolución dinámica sube cuando se sostiene pegada a 30 (0,95 del objetivo) y deshace
si no aguanta. Las pruebas de coste llevan `tope30: false`.

`[VERIFICADO]` en Safari, Brisa, resolución dinámica real, dos pares alternados
(intervalo entre renders reales, no llamadas a requestAnimationFrame):

| | pintados | p50 | p95 | nivel que acaba usando |
|---|---|---|---|---|
| sin tope | 30,3-31,5 fps | 19-22 ms | 77-94 ms | 2-3 |
| con tope | 27,9-28,5 fps | 34-35 ms | 45-48 ms | 2-3 |

Los tirones grandes se quedan en la mitad; se pierden ~2 fps de media. Un ~30 % de los
cuadros aún tarda 37-50 ms (los de la lectura de olas pasan de 33 ms).

### F3 hecho en parte: shader del agua (2026-09-25, sin commit)

Banco: se pinta solo el agua 12 veces esperando a la GPU, con variantes del texto del
shader aplicadas en la misma página y medidas en pares base–variante–base (sin pares el
reloj de la GPU movía la base ±30 % y todas las variantes parecían ahorrar).

`[VERIFICADO]` Coste de cada parte (Brisa, 72 %, agua ~16 ms en esa tanda; sin sombreado
2,5 ms): cascadas 1 y 2: 3,0 · grano: 1,7 · momentos: 1,3 · espuma desenfocada: 1,1 ·
cielo medio: 1,1 · `luzSol` repetida: 0,9 · rachas: 0,9 · vetas: 0,8 · especular: 0,75 ·
reproyección del cielo: 0,7 · reflejo del cielo: 0,6 · bruma (en Temporal): ~2,3.
No hay un punto caliente: el coste está repartido.

Cambios (todos con el mismo resultado salvo el último, que es interpolación):
1. Cascadas 1 y 2 sin lecturas donde su peso ya es 0 (`vDist` ≥ 3600 / 900 m).
2. Grano de espuma solo donde su mezcla no es 0.
3. `luzSol(L, 0.0)` una vez por píxel (`luzL`): el compilador no la reaprovechaba.
4. `cieloMedioMapa()`: la media del cielo con coordenadas fijas del mip superior, sin
   reproyección; sustituye la misma expresión repetida en cinco shaders.
5. Bruma: `colorBrumaCon` recibe la media del cielo y la luz ya calculadas.
6. Rachas por vértice (`RACHA_GLSL`, `vMssRacha`), como un sombreado de Gouraud.

Medido en pares:
- 1-4: −0,9 ms en Brisa, −1,7 a −2,75 ms en Temporal. Imagen: Brisa y Caribe idénticas
  (diferencia media 0,02 y 0,003 sobre 255); Temporal 0,74 de media (la media del cielo
  sin reproyección), casi todo < 8 niveles.
- 5: −0,8 ms en Temporal, imagen idéntica (0,0009).
- 6: −0,5 ms. Brisa máximo 8 niveles; Calma 0,3 de media con destellos del sol algo
  distintos, iguales a la vista. Con la cámara girando, la diferencia entre fotogramas
  es la misma por vértice que por píxel (1,305 / 1,346): no nada.
- Todos los preajustes, buceo y cámara cortando la superficie compilan y se ven bien.

Total: el agua baja ~14 % en Brisa y ~15-20 % en Temporal.
En fps de la app entera al 72 % (sin tope, tres pares alternados, con el Mac
calentándose de 33 a 25 fps durante la tanda): Temporal 24,4 → 26,6 (+9 %, gana en los
tres pares); Brisa 28,1 → 27,9, dentro del ruido (el agua es ~1/3 del fotograma y
1,4 ms no asoma sobre ±15 %).

**Siguiente:** lo que queda del agua es trabajo que sí se ve (cascadas cercanas,
momentos, espuma). Siguiente partida: la simulación local (17-20 %).

### Simulación local: medida, sin cambios (2026-09-25)

`[VERIFICADO]` En Safari, pasos seguidos sin sincronizar entre partes: un paso completo
cuesta **~2,9 ms** (la corriente 0,53; cada una de las 3 FFT 0,7-0,8). Va a 30 Hz: ~3 ms
por fotograma, ~10 % y no el 17-20 % del perfil. El perfil por pasada infla lo que tiene
muchas pasadas cortas (cada espera añade ~0,4 ms).
La FFT del oleaje (`sim.update` con las tres cascadas) cuesta 4,2-5,6 ms; con los
intervalos de `INTERVALO_CASCADA`, del orden de la mitad por fotograma.

- FFT en RGBA: 1,5 ms frente a 0,75 en RG. El coste son los bytes, no las pasadas:
  juntar la FFT de altura y la de velocidad en una RGBA no ahorraría nada.
- Half float en la simulación local: descartado (documentado en el código: la ola a
  20 m cae de 0,164 a 0,058 m).
- Margen que queda: FFT radix-4 (menos escrituras; afectaría a oleaje y simulación,
  unos ~4-5 ms de FFT por fotograma en total), del orden de 1-1,5 ms. Corriente con
  Jacobi arrancando de la presión anterior y menos iteraciones: <0,3 ms y cambia la
  física. (criterio del usuario: 30 fps estables frente a ~38
irregulares) y la GPU: escena (shader del agua, F3) y simulación local.

---

## F1. Composer más ligero: formato y bloom

`[SOSPECHA]` La GPU integrada va limitada por ancho de banda y el composer mueve mucho.

1. **Formato empaquetado.** `composerRT` es RGBA HalfFloat (8 bytes por píxel). Pasarlo a
   `R11F_G11F_B10F` (4 bytes) conserva HDR para el bloom y reduce el tráfico a la mitad.
   Riesgo: menos precisión en el azul y banding en el degradado del cielo. Se corrige con
   el punto 3.
2. **Bloom de filtro dual (Kawase).** `UnrealBloomPass` hace desenfoque gaussiano
   separable a 5 niveles. El filtro dual (bajar y subir de resolución con 4-5 lecturas
   por paso, empezando a 1/2) da un halo parecido con muchas menos lecturas.
3. **Dithering en la salida** (el truco de las paletas de 256 colores): ruido azul o
   Bayer de ±0.5/255 antes de cuantizar, en `OutputPass`. Borra el banding del cielo.

**Verificación:** ms del bloom antes y después (F0); comparar capturas del disco solar
al atardecer y del cielo con degradado (sin bandas visibles, halo de tamaño parecido).

---

## F2. FFT con menos pasadas

Cada cascada hace ~21 dibujos por actualización: espectro, 16 mariposas radix-2
(2·log2 256), ensamblado, derivadas, momentos y copia. En Intel cada pasada tiene un
coste fijo aparte de sus píxeles.

1. **Quitar la copia `dispPrev`**: alternar dos targets de desplazamiento en vez de
   copiar. Un dibujo menos por cascada, sin cambio de resultado.
2. **Derivadas y momentos en una pasada con MRT** (`WebGLRenderTarget` con `count: 2`):
   comparten lecturas. Otro dibujo menos.
3. **Radix-4 (Stockham)**: 8 pasadas en vez de 16 por cascada. El cambio más grande
   de la fase.

**Verificación:** el desplazamiento y las normales tienen que salir iguales al bit o con
error < 1e-4 (`readRenderTargetPixels` antes y después, con semilla fija). Después
`arnes/verifica-espectro.mjs` y `arnes/mide-fluido.sh`.

---

## F3. LOD por píxel en el agua

`[SOSPECHA]` El fragment shader del agua (~700 líneas) aplica el mismo trabajo a un
píxel del horizonte que a uno junto al barco.

- A partir de la distancia a la que la cascada fina ya está en su último mip, no
  leerla.
- Fuera de la zona de simulación local, saltarse estela, huella del barco y espuma de
  contacto (ramas uniformes por bloques de píxeles; baratas en GPU).
- Malla proyectada: menos filas cerca del horizonte, donde se juntan muchos vértices
  en pocos píxeles.

Solo si F0 confirma que el agua es de lo que más pesa.

**Verificación:** diferencia de capturas < umbral en 4 encuadres; comprobar que no
aparece ninguna línea de corte donde cambia el LOD (mirar varios segundos en
movimiento, porque al usuario le molesta lo que parpadea).

---

## F4. Suavidad: quitar picos

La media puede mejorar y seguir habiendo tirones. Picos conocidos `[VERIFICADO]`:

1. **Bandas de cielo**: 11-23 ms cada una en la HD 6000. Duplicar `BANDAS_CIELO`
   (bandas más finas): mismo coste por segundo, la mitad de pico.
2. **Entorno (cubo + PMREM, 3-5 ms cada 2 s)**: una cara del cubo por fotograma
   (6 fotogramas) y el PMREM en el séptimo.
3. **Tope a 30 fps estable** (el truco de las consolas): si Media no sostiene 60, pintar
   un fotograma de cada dos de `requestAnimationFrame`. 30 regulares se ven mejor que un
   ritmo que salta entre 22 y 28. Casilla en el panel, activada en Media y Baja.

**Verificación:** p95 del tiempo de fotograma antes y después (F0).

---

## F5. No pintar si no cambia nada (menor)

Con la pausa activa y la cámara quieta, no llamar a `composer.render()`. Ahorra
batería y calor. Así el Mac tampoco se calienta mientras se deja abierto.

---

## Orden y criterio de éxito

F0, después F4.1-F4.2 (sin riesgo visual), F2.1-F2.2 (sin cambio de resultado) y luego
F1, F2.3, F3 y F4.3, en el orden que diga la tabla de F0.

Éxito: Media a 30 fps estables en la HD 6000 al 85 % o más de resolución, con p95 < 40 ms,
y las baterías de física (`mide-fluido.sh`) iguales. Un commit por fase, solo cuando lo
pida el usuario.
