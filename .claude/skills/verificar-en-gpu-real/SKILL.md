---
name: verificar-en-gpu-real
description: Método para verificar efectos visuales y de rendimiento en WebGL con GPU real antes de entregarlos - sonda en Safari con escenas JSON, capturas y medidas por escena, A/B alternado de fps, convertir lo visual en números, estabilidad temporal (parpadeos), aislar causas con copias de prueba y comparar con un vídeo de referencia. Úsala después de cualquier cambio visual o de rendimiento en oceano-fft-threejs.html o en otro proyecto three.js, y siempre antes de decir que algo "se ve bien" o "no cuesta".
---

# Verificar en GPU real

Regla: **nada visual se da por bueno sin verlo en GPU real y sin un número que lo
respalde.** Lo que se ve en SwiftShader, o lo que "debería" pasar, no cuenta.

## 1. Dónde medir

- **Safari** en este Mac (Intel HD 6000, macOS 12) usa la GPU real.
- Chrome automatizado (Playwright) cae **a veces** en SwiftShader, que es ~100 veces más
  lento y no muestra centelleos, bloom ni movimiento: mirar siempre el renderer
  (`gl.getParameter(gl.RENDERER)`) antes de fiarse.
- WebGPU en esta máquina calcula mal en silencio (cielo negro, 10 fps): no sirve.

## 2. La sonda (`arnes/safari-sonda.mjs`)

Abre en Safari una copia del HTML con ganchos, recorre escenas y devuelve por POST la
captura del canvas, los fps (contador propio) y los errores de consola, incluidos
shaders que no compilan. Capturas en `/tmp/sonda-<prefijo>-<nombre>.png`.

```bash
node arnes/safari-sonda.mjs escenas.json [html-a-probar] [prefijo]
```

```json
[{ "nombre": "yate30", "cfg": { "preajuste": "Calma glaseada", "resolucionDinamica": false },
   "antes": "P.tipoBarco='yate'; ponBarco('yate'); estadoBarco.vel = 15.4;",
   "espera": 10, "fps": 2,
   "medir": "({ nudos: estadoBarco.nudos, calado: simComun.uCaladoBarco.value })" }]
```

- `cfg` pasa por `__apply` (preajuste, cámara, parámetros de P); `antes` corre tras
  aplicar; `medir` corre tras la captura y va al informe. El estado persiste entre
  escenas: la segunda puede reutilizar funciones que definió la primera en `antes`.
- Mover la cámara con `setTimeout` dentro de `antes` para encuadrar justo antes de la
  captura (el barco se mueve).
- Leer texturas de la GPU para medir: copiar a un target Float con `blit` y
  `renderer.readRenderTargetPixels` (ver `__leeSim` en `arnes/mide-fluido.js`).
- Resolución dinámica apagada (`resolucionDinamica: false`) para capturas comparables.
- **Cierra las demás pestañas de Safari** con la página abierta: dos a la vez bajan los
  fps a la mitad y la medida no vale.

## 3. A/B de coste

- El Mac se calienta: los fps de la misma versión varían ±30-40 % entre tandas. Un A/B
  seguido miente. **Alternar**: A, B, A, B con la misma escena y comparar pares.
- Guardar la versión anterior antes de tocar (`cp oceano-fft-threejs.html
  <scratchpad>/X0.html`) y pasarla como segundo argumento de la sonda.
- Para coste fino de una función, cronometrarla en bucle dentro de `medir`
  (`performance.now()` sobre 50-200 llamadas); para la GPU, `gl.finish()` después.
- Si la diferencia queda dentro del ruido, decirlo así: "sin coste medible".

## 4. Convertir lo visual en números

Antes de cambiar nada, decidir qué número debe moverse y en qué sentido. Ejemplos que
funcionaron:

| Queja o objetivo | Medida |
|---|---|
| "la estela es corta" | metros detrás del barco con ola > 3 cm o espuma > 0.05 |
| "la ola es pequeña/grande" | cresta-valle a 20 m detrás, frente a la lancha de referencia |
| "el rocío atraviesa el barco" | partículas dentro del casco o la cabina (máximo en 5 s) |
| "el barco rebota/tiembla" | RMS de su movimiento frente al del agua en la misma tanda |
| "hay un halo" | espuma media en un anillo de 0-3 m alrededor del casco |
| "se ve a golpes" | serie temporal cada 0.2 s: cuántas muestras se apagan |

- Comparar **relaciones en la misma tanda** (barco/agua, antes/después) y no valores
  sueltos entre tandas: el mar cambia de una a otra.
- Medir también lo que no se quiere romper (batería física `arnes/mide-fluido.sh`,
  fps, errores). Si una prueba empeora a propósito, explicar por qué y dar la cifra de
  control (p. ej. `faseEspuma` 0.22 por las manchas; sin ellas 0.82).

## 5. Estabilidad en el tiempo

Un efecto que depende de un estado discreto que cambia (qué tramo del casco está mojado
en este instante) se enciende y apaga con el cabeceo. En una captura fija se ve bien y
en movimiento molesta muchísimo. **Registrar la serie** (`setInterval` cada 0.2 s en
`antes`, devolverla en `medir`) y contar cortes antes de entregar. Si parpadea: suavizar
en el tiempo o quitarlo.

## 6. Aislar la causa

Cuando algo sale mal y no está claro de dónde viene, generar copias de prueba con una
sola pieza desactivada (reemplazo de texto sobre el HTML con Python, a un archivo del
scratchpad) y capturar la misma escena con cada una. Así se vio que el halo del barco
parado era el agua aireada (desaparecía sin ella) y no el reflejo. Otra técnica:
pintar la pieza sospechosa de un color imposible (rojo opaco) para ver si se dibuja y
dónde.

## 7. Comparar con una referencia

- Vídeo del usuario: sacar fotogramas con `swift fotogramas.swift <video> <salida> 16`
  (script al lado de esta skill; no hay ffmpeg). Copiar antes el vídeo a una ruta
  simple: los nombres de capturas de macOS llevan caracteres invisibles.
- Enumerar qué hace que la referencia se vea natural (volumen, color, continuidad) y
  capturar la simulación con encuadres parecidos para comparar lado a lado.
- Decir con honestidad qué queda por debajo de la referencia.

## 8. Antes de decir "hecho"

- Capturas miradas (no solo generadas), números antes/después, errores = 0, coste
  medido o declarado dentro del ruido, estabilidad temporal si el efecto se mueve.
- Si algo no se pudo comprobar, decirlo tal cual.
