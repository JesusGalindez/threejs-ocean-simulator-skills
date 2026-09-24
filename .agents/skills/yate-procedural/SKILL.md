---
name: yate-procedural
description: Cómo modelar un yate a motor realista por código en three.js (sin archivos 3D) - plano de formas del casco a partir de fotos, casco de planeo con pantoque duro, cubiertas, timonera, techo, muebles, interior completo con camarotes, baño y sala de máquinas, texturas de lienzo, cortes para ver dentro, verificación contra fotos y cómo meterlo en el mar. Úsala al crear o retocar el D50 (yate/d50.js), al modelar otro barco a partir de fotos, o al integrar un barco nuevo en oceano-fft-threejs.html.
---

# Yate procedural por fuera y por dentro

Referencia viva: `yate/d50.js` (De Antonio D50 Coupé, ~900 líneas, `crearYateD50`,
`formasD50`), visor `yate/index.html`, fotos en `yate/referencias/` (solo en local: son
del fabricante y no se publican). El velero de
`velero/src` (TypeScript) sigue la misma filosofía en un proyecto con Vite.

## 0. Antes de modelar: medidas y marco

- **Ficha técnica** (eslora, manga, calado) + **una foto de perfil** a escala: se
  midieron alturas y posiciones sobre `referencias/d50-3.png` (48.5 px/m). Anótalo en la
  cabecera del archivo; es lo que permite rehacer una medida después.
- Marco fijo y escrito en la cabecera: **+X proa, +Y arriba, +Z estribor, y = 0 la
  flotación de diseño, 1 unidad = 1 m**. El mismo que el velero: el mar gira ambos igual
  (`rotation.y = −π/2`).
- Todo en un archivo con una sola exportación que devuelve un `Group`; `userData` lleva
  `materiales`, `ponCorte(nivel)` y `actualiza(t)` (lo animado, p. ej. la bandera).

## 1. Plano de formas (lo más importante)

El casco es un **loft de secciones**. Con un parámetro s (0 espejo → 1 roda) se definen
curvas suaves (`smoothstep`, potencias), no puntos sueltos:

- `quillaY(s)`: fondo en V casi recto; el pie de roda sube en los últimos metros.
- `pantoqueY(s)`, `pantoqueZ(s)`: la arista del fondo de planeo (casi en la flotación,
  sube hacia la roda).
- `regalaZ(s)`: manga máxima casi hasta la timonera y proa llena que se afina.
- `regalaY(x)`: altura de la borda por tramos (popa baja, bañera, timonera, proa alta).
- Lanzamiento de roda y un abombado suave entre aristas.
- `costadoZ(x, y)`: semimanga a cualquier altura (costado sobre el pantoque, fondo en V
  debajo). **Todo lo demás se apoya en ella**: interiores, parches del costado, y el mar
  (que la hornea para su estela y su rocío vía `formasD50`).

## 2. Casco y cubiertas

- **Pantoque duro**: costado y fondo en mallas separadas, así la arista queda viva
  (una sola malla la suaviza al calcular normales). Deflector de spray y dos redanes
  por banda en el fondo.
- Antiincrustante por shader (`onBeforeCompile` con la posición local): oscuro bajo una
  línea que sube hacia proa, y `gl_FrontFacing` para que por dentro el casco sea forro
  blanco (sin eso el interior salía negro).
- Cubiertas a niveles (`cubiertaY`: motores, bañera, pasillos) con huecos (escalera,
  salón de proa); frentes verticales entre niveles; regala y cara interior de la borda.
- Ayudantes de geometría reutilizables: `malla` (filas de puntos → malla),
  `plano` (polígono horizontal con huecos), `losa` (extrusión con bisel),
  `rectRedondeado`, `barra`, `caja`, `parcheCostado` (ventanas, logos y rejillas que
  siguen la curva del costado), `mamparo` (con vanos de puerta).

## 3. Superestructura y detalle exterior

Timonera con vidrios, marcos, montantes y limpiaparabrisas; techo que vuela sobre la
bañera con paneles solares, radar, antenas, asta y **bandera que ondea**
(`actualiza(t)`); solárium, comedor de bañera en U con mesas de teca, salón de proa;
herrajes (cornamusas, molinete, ancla, luces de navegación); fuerabordas escondidos
bajo el solárium de los que solo asoman las colas (el D50 lleva 4).

## 4. Interior

- Cubierta inferior por zonas en x (comedor, vestíbulo con baño, camarote de armador)
  con suelos a su altura, mamparos con puertas y escalera central.
- **Todo apoyado en `costadoZ` a la altura del suelo** (`anchoInterior`): en un casco en
  V las piezas a ancho fijo atravesaban el casco. Estantes y armarios que siguen el
  costado con `losa`.
- Techos interiores con algo de emisión: la sombra del sol no deja llegar luz y salían
  negros.
- Luz de día por las ventanas del casco vista desde dentro (material emisivo).
- **Cortes** (`ponCorte('Exterior'|'Timonera'|'Camarotes')`) para ver dentro sin
  cámaras imposibles; vistas interiores con gran angular (fov 65).

## 5. Materiales y texturas

Texturas de lienzo en tiempo de carga (`lienzo`): teca con juntas, roble, células
solares, rotulación, rejillas, bandera. Nada de archivos: el yate va incrustado en un
HTML de CodePen. Materiales físicos con barniz para gelcoat y vidrio; en el mar se
pasan a estándar al fundir (a esa distancia no se distingue).

## 6. Verificar contra las fotos

`node arnes/yate-captura.mjs "Perfil,Aérea 3/4" [estudio|mar] <carpeta> [corte]`
abre el visor en Safari y guarda capturas desde las mismas vistas que las fotos.
Comparar lado a lado: proporciones, línea de flotación, altura de borda, ventanas.

## 7. Meterlo en el mar

1. `node arnes/incrusta-yate.mjs` copia `d50.js` en el HTML entre `YATE:INICIO/FIN`
   (no editar ese bloque a mano).
2. Tipo en `TIPOS_BARCO` (ver skill `agua-y-objetos`): forma desde `formasD50`, calado,
   asiento de planeo, hélices, empuje, `presionDinamica`, `vMax`.
3. Quitar el interior (no se ve desde fuera) y **fundir lo estático por material**:
   el D50 queda en 24 mallas (el reflejo y la sombra repiten las llamadas).
4. Medir la caja del techo antes de fundir (luego el grupo queda vacío) y solo la losa:
   con el radar y las antenas la cabina medía 5.1 m de alto.

## Errores que ya cometimos (no repetir)

- Piezas a ancho fijo en un casco en V: atraviesan el costado.
- Antiincrustante sin `gl_FrontFacing`: interior negro.
- Cubiertas de una cara: techos invisibles desde abajo.
- Vistas interiores con el fov normal: estrechas y oscuras.
- Medir la cabina con todo el grupo del techo (mástil y antenas incluidos).
- Una sola malla para costado y fondo: el pantoque se redondea.

## Cómo verificar

Capturas del visor frente a las fotos (§6); en el mar, `arnes/safari-sonda.mjs` con
vistas de perfil, 3/4 y cenital; mallas y llamadas contadas tras fundir; fps frente al
velero con la misma vista.
