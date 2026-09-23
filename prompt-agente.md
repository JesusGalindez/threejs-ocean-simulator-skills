# Prompt para el agente

Copia el contenido de abajo como instrucción, junto con los dos archivos adjuntos:
`oceano-fft-threejs.html` y `mejoras-oceano.md`.

---

## Instrucción

Vas a trabajar sobre `oceano-fft-threejs.html`, un simulador de océano FFT en Three.js
contenido en un único archivo HTML. En `mejoras-oceano.md` tienes la especificación
completa: arquitectura, defectos confirmados, sospechas sin confirmar y trabajo
pendiente.

**Léete `mejoras-oceano.md` entero antes de escribir una sola línea.** En particular la
sección 2, que explica por qué buena parte de lo que ahí se afirma puede estar mal.

### Qué se espera de ti

Corregir los defectos, construir las mejoras que faltan y devolver el archivo
funcionando, junto con un informe de lo que hiciste y de lo que mediste.

### Reglas de trabajo

**1. Mide antes de arreglar.**

Este proyecto ha tenido ya cuatro errores que solo aparecieron al medir y que eran
invisibles leyendo el código: una normalización de amplitud un 45 % alta, la fila de
Nyquist rompiendo la simetría hermítica, un umbral de bloom expresado en las unidades
equivocadas, y un contador de fps con un suelo artificial por un `dt` limitado.

Antes de tocar nada, monta el arnés de verificación de la sección 5 del documento y
comprueba cuáles de los defectos listados existen de verdad. Si alguno no existe, dilo
y no lo arregles. Si encuentras otro que no está en la lista, añádelo.

**2. Cada cambio termina verificado, no escrito.**

Después de cada modificación:
- comprobación de sintaxis del módulo JavaScript,
- ejecución en navegador con captura de errores de consola (ahí es donde aparece
  cualquier shader que no compile),
- captura visual de las escenas afectadas y **mírala**.

No des un cambio por bueno porque el código parezca correcto.

**3. Trabaja por fases, dejando la simulación funcionando entre cada una.**

Nada de un refactor gigante. Cada fase termina con el archivo en un estado ejecutable y
verificado. Si una fase rompe algo, se detecta ahí y no tres cambios después.

**4. Usa anclas exactas al editar.**

El archivo tiene ~1490 líneas. Edita por sustitución de cadenas exactas y **falla
ruidosamente si el ancla no aparece exactamente una vez**. No edites por número de
línea: cualquier cambio anterior los desplaza.

**5. Respeta las restricciones inviolables.**

Están en la sección 0 del documento. Las tres que más fácilmente se rompen sin darse
cuenta:

- **Un solo archivo HTML**, pegable en el panel HTML de CodePen con CSS y JS vacíos.
- **`estimateHs()` en JavaScript debe replicar exactamente el espectro del shader.** Si
  cambias uno sin el otro, el lector de altura significativa empieza a mentir y pierdes
  el único instrumento de medida del proyecto.
- **No quites los `#include <tonemapping_fragment>` ni `<colorspace_fragment>`** de los
  materiales aunque parezcan redundantes con el composer. Three los anula solo al
  pintar sobre un render target; están ahí a propósito.

**6. Todo en español**: comentarios, nombres de controles, textos de interfaz.

**7. Los ganchos de depuración no se entregan.**

Genera la copia de prueba con un script a partir del original. No metas
`window.__loQueSea` en el archivo final. Compruébalo antes de entregar.

### Cómo informar

En el informe final, separa con claridad:

- **Lo que verificaste**, con el número concreto que lo respalda.
- **Lo que arreglaste**, y cómo comprobaste que quedó arreglado.
- **Lo que resultó no ser un problema**, si algo de la especificación no se sostuvo al
  medirlo.
- **Lo que no pudiste comprobar**, y por qué.

Esto último importa tanto como lo demás. Si no llegaste a ejecutarlo en una GPU real,
dilo con esas palabras y no describas el resultado como si lo hubieras visto. Si un
número viene de un cálculo y no de una medida, márcalo.

No adornes el informe. Un defecto que sigue ahí y está declarado vale más que uno que
se da por resuelto sin pruebas.

### Sobre las decisiones de diseño

Cuando la especificación proponga una solución concreta y tú veas una mejor, propón la
tuya y explica por qué. El documento lo escribió alguien que no pudo ejecutar el
proyecto en hardware real; tú probablemente sí puedas, y eso te da mejor información.

Pero si vas a apartarte de algo marcado como restricción inviolable, pregunta antes.

### Por dónde empezar

La sección 6 del documento propone un orden. Está pensado para que las mejoras que
arreglan defectos concretos vayan antes que las que añaden cosas nuevas, y para que la
validación numérica preceda a cualquier cambio de espectro.

Reordénalo si al ejecutarlo en GPU real descubres que las prioridades son otras. Explica
por qué lo reordenaste.
