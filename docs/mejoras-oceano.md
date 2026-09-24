# Simulador de océano FFT — especificación de correcciones y mejoras

Documento de traspaso. Describe el estado real del archivo `oceano-fft-threejs.html`,
los defectos confirmados, las sospechas sin confirmar y el trabajo pendiente.

**Regla de lectura:** cada punto está marcado como `[VERIFICADO]`, `[SOSPECHA]` o
`[NO PROBADO]`. No trates una sospecha como un hecho. Si un `[SOSPECHA]` resulta
falso al medirlo, dilo y no lo arregles.

---

## 0. Contexto imprescindible

### Qué es el archivo

Un único HTML autocontenido (~1490 líneas) que se pega en el panel HTML de CodePen.
Simula la superficie del mar con el método espectral de Tessendorf: no son olas de
Gerstner sumadas, es una IFFT compleja 2D resuelta entera en GPU.

Importa three.js 0.160 vía importmap desde jsDelivr. Sin bundler, sin build.

### Arquitectura actual

**Cadena de pasadas GPU, por cascada** (materiales `ShaderMaterial` sobre un quad):

1. `H0_FRAG` — genera ĥ0(k) y conj(ĥ0(−k)). Gaussianas por Box-Muller sobre hash.
   RGBA = (h0k.x, h0k.y, h0mk.x, −h0mk.y).
2. `SPECTRUM_FRAG` — evolución temporal. Empaqueta dos campos reales hermíticos en
   una sola IFFT compleja: salida 0 = ĥ + i·D̂x, salida 1 = D̂z.
3. `BUTTERFLY_FRAG` — 2·log2(N) pasadas Cooley-Tukey radix-2, tabla de twiddles
   precalculada en CPU en una textura (ancho = etapas, alto = N).
4. `ASSEMBLE_FRAG` — permutación (−1)^(x+y), aplica choppiness λ, divide `GAIN`.
5. `DERIV_FRAG` — diferencias centrales → pendientes, jacobiano J, espuma acumulada
   con ping-pong. Salida `vec4(slope.xy, foam, J)`.

Con 3 cascadas y N=256 son unas 108 pasadas por frame.

**Física implementada**

```
h(x,t) = Σ ĥ(k,t) e^{ik·x}
ĥ(k,t) = ĥ0(k) e^{iωt} + ĥ0*(−k) e^{−iωt}
ω(k)   = sqrt( g·|k|·tanh(|k|·D) )        profundidad finita
D(x,t) = Σ −i (k/|k|) ĥ(k,t) e^{ik·x}     desplazamiento horizontal
ĥ0(k)  = (ξr + iξi) · ½ · sqrt(S(k)) · Δk
```

**Post-proceso**: `EffectComposer` → `RenderPass` → `UnrealBloomPass` → `OutputPass`.
La escena se pinta en HDR lineal sobre un `WebGLRenderTarget` con `HalfFloatType` y
`samples: 4`. El tonemapeo ACES se aplica una sola vez, en `OutputPass`.

> Detalle que hay que respetar: los materiales conservan
> `#include <tonemapping_fragment>` y `#include <colorspace_fragment>`. three los
> anula automáticamente al pintar sobre un render target, así que **no hay doble
> conversión**. Si alguien los quita "para limpiar", el archivo deja de funcionar sin
> composer. Déjalos.

**Cielo**: se hornea a una textura equirrectangular (por defecto 1024×512, `HalfFloat`)
con mapeo `v = sqrt(dir.y)`, que concentra resolución en el horizonte. La cúpula y el
agua muestrean esa textura en vez de evaluar la atmósfera por píxel. El canal alfa
guarda la transmitancia, que sirve para apagar el brillo especular cuando hay una nube
delante del sol. El rehorneado está limitado a 12 Hz.

**Otros elementos**: malla radial exponencial que sigue a la cámara (`radialGrid(200,
400, 1.0, 12000)`, ~80k vértices); cielo analítico Preetham; dos capas de nubes
procedurales; espuma por jacobiano; mar de fondo (swell) como término gaussiano de
banda estrecha sumado al espectro.

### Restricciones inviolables

1. **Un solo archivo HTML.** Nada de módulos externos propios, ni CSS aparte, ni JS
   aparte. Debe seguir pegándose en el panel HTML de CodePen con los paneles CSS y JS
   vacíos.
2. **Solo CDN.** three.js y sus addons desde `cdn.jsdelivr.net`. No añadas
   dependencias nuevas sin justificarlo; si lo haces, que sean del mismo CDN.
3. **Todo en español**: comentarios, nombres de controles, textos de interfaz.
4. **WebGL2 con render targets flotantes.** Ya hay una comprobación de capacidades que
   muestra un mensaje legible si falta. No la elimines.
5. **`estimateHs()` en JS debe replicar exactamente el espectro del shader.** Si tocas
   uno y no el otro, el lector de altura significativa del HUD empieza a mentir y
   pierdes el único instrumento de medida del proyecto. Esto es crítico.

---

## 1. Verificaciones ya hechas — no las repitas desde cero

`[VERIFICADO]` La tabla de mariposas y las pasadas reproducen exactamente la IDFT sin
normalizar: error 3e-12 a N=256. La convención `e^{+2πik/N}` es la correcta.

`[VERIFICADO]` La cadena completa: Dx y Dz coinciden con la suma directa sobre k. El
empaquetado hermítico funciona.

`[VERIFICADO]` Calibración física con constante de Phillips **A = 0.0022**:

| viento (m/s) | Hs del modelo | Hs real (0.021·V²) |
|---|---|---|
| 8  | 1.00 m | 1.34 m |
| 12 | 2.24 m | 3.02 m |
| 20 | 6.17 m | 8.40 m |
| 30 | 13.94 m | 18.90 m |

Escala exactamente como V², que es lo que exige la física. El factor ~0.74 respecto al
valor de mar completamente desarrollado viene del parámetro `contraviento: 0.10`, que
atenúa las olas que van contra el viento. Es una decisión de modelado, no un error.

`[VERIFICADO]` El swell se normaliza numéricamente contra la rejilla real: pides 3.2 m
de Hs de swell y mides 3.21 m. Sin swell, con viento 3.5 m/s, quedan 0.21 m.

`[VERIFICADO]` Cero errores de consola. Todos los shaders compilan. Los caminos de
reconstrucción (cambiar resolución 64/128/256/512, número de cascadas 1–3, parches y
pesos extremos) aguantan sin excepciones.

`[VERIFICADO]` Rango del búfer HDR del cielo: luminancia media 2.06 lineal, máxima
11.31, máxima en el horizonte 3.72. **Este dato es la razón de que el umbral del bloom
se exprese después de la exposición** (`umbral / exposición`): con el umbral en
unidades lineales florecía el cielo entero.

---

## 2. Advertencia grande sobre todo lo demás

`[NO PROBADO]` **Nada se ha ejecutado nunca en una GPU real.**

Toda la validación se hizo en Chromium headless con rasterizado por software
(SwiftShader), a **0.85 fotogramas por segundo**. Eso es del orden de cien veces más
lento que una GPU de escritorio.

Consecuencias prácticas:

- No se ha visto el brillo solar animarse a 60 fps. Es plausible que centellee de forma
  sucia al mover la cámara.
- No se ha visto la deriva de nubes en movimiento continuo. El rehorneado a 12 Hz está
  justificado por cálculo, no por observación.
- No se ha visto el bloom en movimiento.
- Las cifras de coste son relativas y bajo software: 1.05 fps antes del último paquete,
  0.85 después. Un 19 % de coste. En hardware real el reparto puede ser muy distinto.
  Lo único que se midió por separado es que **MSAA era el gasto individual mayor**, por
  encima del bloom.

**Primera tarea del agente que reciba esto: abrirlo en un navegador con GPU real y
comprobar cuáles de los defectos de la sección 3 existen de verdad.** Es posible que
alguno no exista y que aparezca otro que aquí no está.

---

## 3. Defectos confirmados

### 3.1 Aspecto lavado con el sol alto — PRIORIDAD ALTA

`[VERIFICADO]` que el defecto existe. `[SOSPECHA]` en cuanto a la causa exacta.

**Síntoma**: con elevación solar por encima de ~40°, el mar pierde color y se vuelve
gris pálido. Los preajustes "Caribe" y cualquier escena de mediodía salen lechosos en
vez de turquesa.

**Confirmado que no es regresión**: se hizo un A/B con la misma cámara contra la
versión anterior a las nubes y el bloom. Ya estaba así antes.

**Causa probable**, por orden de sospecha:

1. El cielo de Preetham a elevación alta produce un horizonte muy brillante y
   desaturado. El agua lejana lo refleja casi puro por Fresnel rasante.
2. La rugosidad falsa por distancia (ver 3.2) aplana el especular.
3. El color del agua es un selector RGB plano, sin absorción espectral (ver 4.3).

**Cómo abordarlo**: no lo ataques de frente con un "factor de saturación". Arregla 3.2
y 4.3 primero y vuelve a mirar. Es muy posible que se corrija solo.

### 3.2 La rugosidad por distancia es un apaño sin física — PRIORIDAD ALTA

`[VERIFICADO]` que es un apaño; está reconocido en el propio código.

**Dónde**: `WATER_FRAG`, la línea

```glsl
float rough = clamp(uRoughness + smoothstep(60.0, 3000.0, vDist) * 0.09, 0.015, 1.0);
```

**Problema**: subir la rugosidad con la distancia no tiene justificación. Calma el
horizonte, sí, pero lo vuelve mate cuando debería seguir siendo especular. Y es la
causa más probable del centelleo sucio del brillo solar al mover la cámara.

**Solución correcta**: rugosidad derivada de la varianza de pendiente perdida al
filtrar el mipmap. Es lo que hacen LEAN mapping y el filtrado que describe Bruneton
para océanos.

Implementación:

1. Añadir un render target por cascada con los momentos de segundo orden
   `(sx², sz², sx·sz)`, con mipmaps y anisotropía, igual que los de normales.
   Se rellena en `DERIV_FRAG` (una salida más, o un target aparte).
2. En `WATER_FRAG`, muestrear ese target y el de pendientes **al mismo nivel de LOD**.
3. Varianza = `<s²> − <s>²`.
4. `α²_efectiva = α²_base + 2·varianza`, donde α = rugosidad².
5. Eliminar por completo el término de distancia.

**Criterio de aceptación**: el horizonte deja de centellear al orbitar la cámara y
sigue reflejando el sol de forma especular, no mate.

**Aviso**: esto añade un render target por cascada más su cadena de mipmaps. Es la
mejora más cara de esta lista. Mide el coste antes y después.

### 3.3 La espuma no se mueve con el agua — PRIORIDAD MEDIA

`[VERIFICADO]` por inspección del código.

**Dónde**: `DERIV_FRAG`, línea

```glsl
float prev = texture2D(uPrev, vUv).z;
float foam = clamp(max(prev - uDelta * uDecay, fold * uGainF), 0.0, 4.0);
```

Lee la espuma anterior en el **mismo téxel**. Se genera donde el jacobiano se pliega y
se disipa en el sitio.

**Problema**: en el mar real la espuma nace en la cresta, se queda atrás mientras la ola
avanza, y se estira en vetas paralelas al viento (*windrows*). Su ausencia es un
delator inmediato.

**Solución**: advectar el campo de espuma. Leer la espuma anterior desplazada:

```
uv_prev = vUv − (v_orbital + deriva_Stokes) · dt / uL
```

- `v_orbital`: lo exacto sería otra IFFT por cascada multiplicando por iω en la pasada
  de espectro, pero son 36 pasadas más por frame y **no compensa**. Aproxima con la
  diferencia finita del campo de desplazamiento entre frames. Cuesta un render target
  extra y una copia.
- `deriva_Stokes`: término trivial en la dirección del viento. Es el que genera las
  vetas.

**Riesgo conocido**: en un dominio periódico la espuma advectada se desalinea de las
crestas con el tiempo. El término de disipación lo acota, pero **hay que comprobar
explícitamente que a los dos minutos de simulación no se ha convertido en ruido**.
Déjalo corriendo y mira.

### 3.4 El HUD va con retraso — PRIORIDAD BAJA

`[VERIFICADO]`.

El lector de altura significativa se refresca cada 0.5 s de `dt` acumulado, y `dt` está
limitado a 0.08 s. A tasas bajas el valor mostrado corresponde a una configuración
anterior, lo que confunde al depurar.

Ya se corrigió el contador de fps (usaba el `dt` limitado y por eso tenía un suelo
artificial de 12.5 fps; ahora cronometra con `performance.now()`). **Aplica la misma
corrección al refresco de Hs**: que se actualice por tiempo real, no por `dt` limitado.

---

## 4. Mejoras a construir

### 4.1 Espectro de Elfouhaily en lugar de Phillips — PRIORIDAD MEDIA

Phillips es de 1958. Su cola de alta frecuencia decae como k⁻⁴ cuando las medidas dan
algo más cercano a k⁻³·⁵, y no modela el rango capilar. El espectro unificado de
Elfouhaily (1997) es lo que se usa en la literatura moderna.

**Dónde importa**: las pendientes de onda corta gobiernan la estadística del brillo
solar. Mejor cola, mejor glitter.

**Dos avisos serios**:

1. Elfouhaily se publica como espectro de **curvatura** B(k), no de elevación. La
   conversión y la normalización al ĥ0 discreto es exactamente el punto donde ya
   salieron errores de amplitud antes. **Valídalo numéricamente en Python o Node antes
   de tocar el shader**: integra el espectro, saca Hs = 4·sqrt(varianza) y compara
   contra 0.021·V² y contra la tabla de la sección 1.
2. Recuerda la restricción 5: hay que cambiar **el shader y `estimateHs()` a la vez**.

**Ganancia añadida**: Elfouhaily trae parametrización por edad de ola inversa Ω, lo que
permite un control nuevo de verdad — **madurez del mar**, de 0.84 (completamente
desarrollado, crestas largas) a 5 (mar joven, corto y caótico). Dos mares con el mismo
viento y aspecto radicalmente distinto. Exponlo en la interfaz.

### 4.2 Nubes: pendiente de revisión visual

Las dos capas procedurales funcionan y el manto se cierra correctamente al horizonte
por camino óptico. Pero solo se han visto en capturas estáticas a 0.85 fps.

`[SOSPECHA]` La deriva puede verse a saltos por el límite de 12 Hz del rehorneado. Si
al verlo en movimiento salta, sube el límite o interpola entre dos horneados.

### 4.3 Absorción de Jerlov en lugar de selectores RGB — PRIORIDAD MEDIA

El agua no tiene un "color profundo". Tiene coeficientes de absorción y dispersión que
dependen de la longitud de onda y del contenido de clorofila y materia disuelta.

**Dónde**: `WATER_FRAG`, alrededor de

```glsl
vec3 body = uDeep * (0.14 + 0.86 * NoL);
```

**Solución**: sustituir los dos selectores de color por coeficientes de tipo Jerlov
(I, IA, IB, II, III oceánicos; 1C a 9C costeros) y calcular la transmitancia sobre el
camino óptico del rayo refractado.

**Ganancia**: el turquesa caribeño y el gris del Cantábrico salen del mismo modelo
cambiando un desplegable, en vez de ser dos colores elegidos a ojo. Menos ajuste manual
a largo plazo, y probablemente arregla parte de 3.1.

### 4.4 Insinuación de rotura — PRIORIDAD BAJA

**Limitación estructural, léela antes de intentarlo**: una FFT no puede romper. Cuando
el jacobiano se vuelve negativo la superficie se auto-interseca y ahí acaba lo que el
modelo espectral sabe representar. La rotura de verdad necesita otra representación
(mallas de cresta separadas, o un solver de superficie libre local) y **es un proyecto
aparte, no una mejora de este**.

Lo que sí funciona a media y larga distancia: donde J cae por debajo de un umbral,
sesgar el desplazamiento hacia adelante en la dirección de propagación y añadir un
gancho hacia abajo. Produce la silueta de labio volcado. No es una rotura, es una
insinuación, pero el ojo la compra si no está en primer plano.

**No la actives por defecto en primer plano.**

### 4.5 Rocío arrancado — PRIORIDAD BAJA

En temporal el viento arranca rocío de las crestas. Su ausencia es lo que hace que el
preajuste "Temporal" se vea violento pero seco.

Sistema de partículas en GPU con emisión guiada por el jacobiano. El truco para evitar
lecturas de vuelta desde la GPU: buffer de partículas de tamaño fijo, cada una con una
celda asignada; el vertex shader muestrea la textura del jacobiano en esa celda y si J
está por debajo del umbral, la partícula está viva. Balística con arrastre del viento,
render aditivo.

### 4.6 Interacción con objetos — PRIORIDAD BAJA

Flotación necesita consultar altura en CPU. En WebGL2 se puede hacer asíncrono con
`fenceSync` y `getBufferSubData` para no bloquear el pipeline. **Alternativa más
sencilla y suficiente**: recalcular en CPU la suma de los pocos modos dominantes. Para
la flotación de un barco sobra y no cuesta nada.

La estela de Kelvin se añade como campo de desplazamiento aditivo sobre el resultado de
la FFT.

---

## 5. Infraestructura de verificación — hay que crearla

**Esto no es opcional.** Este proyecto ya ha tenido cuatro errores que solo aparecieron
al medir: normalización de amplitud un 45 % alta, fila de Nyquist rompiendo la simetría
hermítica, umbral de bloom en unidades equivocadas, y un contador de fps que mentía por
un `dt` limitado. Ninguno se veía leyendo el código.

El arnés que se usó no se entrega con el archivo. Recrear estas tres piezas:

### 5.1 Validación numérica (Node o Python)

- Reimplementar la FFT de mariposa fuera de la GPU y compararla con una IDFT de
  referencia. Debe dar error < 1e-10 a N=256.
- Integrar el espectro y comprobar `Hs = 4·sqrt(varianza)` contra la tabla de la
  sección 1.
- Ejecutarlo **cada vez** que se toque el espectro o la normalización.

### 5.2 Arnés de navegador (Playwright + Chromium)

- Servir el HTML con three.js local desde npm. Ojo: si el sandbox bloquea jsDelivr,
  hay que sustituir el importmap por rutas locales al servir.
- Lanzar con `--use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader`.
- Capturar `pageerror` y `console.error`. **Cualquier shader que no compile aparece
  aquí.** Es la red de seguridad principal.
- Inyectar un gancho `window.__apply(cfg, posCamara, objetivo)` y otro
  `window.__rebuild(cfg)` para poder cambiar parámetros desde fuera.
- **Los ganchos de depuración no deben quedar en el archivo que se entrega.** Genera la
  copia de prueba con un script, no editando el original.

### 5.3 Pruebas concretas que deben pasar

| Prueba | Criterio |
|---|---|
| Arranque | Cero mensajes de consola de tipo error |
| Reconstrucción | Cambiar resolución 64/128/256/512 y cascadas 1/2/3 sin excepciones |
| Valores extremos | Viento 1 y 32, choppiness 0, profundidad 3, pesos a 0, parches extremos |
| Hs frente a viento | Debe escalar como V²; comparar con la tabla de la sección 1 |
| Hs del swell | Pedir 3.2 m y medir 3.21 m ± 0.05 |
| Atajo de teclado | La tecla H oculta y muestra el panel |
| Preajustes en cadena | Aplicar los seis seguidos sin errores |
| Coste | Medir fotogramas con un contador propio, **nunca con el HUD** |

### 5.4 Cómo medir el coste correctamente

No uses el lector de fps de la interfaz para tomar decisiones. Cuenta fotogramas con un
contador propio sobre `requestAnimationFrame` durante al menos 20 segundos, y mide con
un viewport pequeño para acumular más muestras.

Mide siempre **por separado**: sin bloom, sin nubes, sin MSAA. Lo que se descubrió así
es que MSAA costaba más que el bloom, que es lo contrario de lo que parecía.

### 5.5 Cómo medir el rango HDR

Para cualquier decisión sobre umbrales de bloom o exposición, no adivines. Renderiza a
un render target `FloatType`, lee píxeles con `readRenderTargetPixels` y saca máximo,
media y máximo en la zona del horizonte. Los valores de referencia actuales están en la
sección 1.

---

## 6. Orden recomendado

1. **Abrir en GPU real y verificar la sección 3.** Reordenar el resto sobre lo que se
   vea, no sobre lo que dice este documento.
2. Rugosidad por varianza de pendiente (3.2). Arregla el centelleo y probablemente
   parte del lavado.
3. Absorción de Jerlov (4.3). Vuelve a mirar 3.1 después.
4. Advección de espuma (3.3).
5. Retraso del HUD (3.4). Es media hora y quita ruido a todo lo demás.
6. Elfouhaily (4.1), con validación numérica previa obligatoria.
7. El resto según lo que se vea.

---

## 7. Contexto histórico que evita repetir errores

- La petición original mencionaba vídeos de referencia en X de `gruberbuilds` y
  `dangreenheck`. **Nunca se pudieron ver**: X bloquea el acceso automatizado y además
  es vídeo. Todo se construyó desde la física, no desde la referencia visual. Si el
  usuario vuelve a mencionarlos, pídele que describa qué le gustó.
- `GAIN = 100.0` es una ganancia interna que mantiene los coeficientes espectrales
  fuera del rango subnormal de half-float en la cascada pequeña. Se divide de vuelta en
  `ASSEMBLE_FRAG`. No la quites.
- La fila de Nyquist se anula entera en `H0_FRAG` porque no tiene pareja −n dentro del
  dominio y rompería la simetría hermítica. Si la reactivas, la IFFT deja de ser real.
- Las cascadas particionan el espectro en bandas de número de onda **sin solaparse**.
  Eso es lo que evita el patrón repetido de un solo parche. No las solapes "para
  suavizar".
