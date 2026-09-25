---
name: agua-y-objetos
description: Cómo hacer que los objetos interactúen con el agua de forma física - barcos y boya que flotan con inercia, estela de Kelvin simulada, ola de proa, hueco de popa, agua aireada, rocío por contacto con el casco, espuma, reflejo y sombra real del barco - en oceano-fft-threejs.html (three.js/WebGL2). Úsala al añadir un barco u objeto flotante, al tocar estela, rocío, espuma de contacto, flotación, piloto o sombra del barco, o para portar esta interacción a otro proyecto.
---

# Agua y objetos: flotación, estela, rocío y espuma

Referencia viva: `oceano-fft-threejs.html`. Busca por nombre: `SIMLOC_GLSL`,
`caladoCasco`, `horneaCasco`, `CASCO_GLSL`, `pasoSimLocal`, `SIM_ESPUMA_FRAG`,
`TIPOS_BARCO`, `preparaTipo`, `mideYate`, `posaFlotador`, `dinamicaBarco`,
`muestreaOlasLocales`, `tramosProa`, `actualizaTramos`, `emiteRocioProa`,
`emiteChorro`, `TIPO_GOTA`, `chocaBarco`, `depositaImpactos`, `actualizaSombraBarco`,
`espumaContacto`. Inspirado en parte en Tidewater (dgreenheck/tidewater, WebGPU).

## 1. Simulación local de ondas (la estela sale de la física)

Ondas lineales de superficie libre resueltas en Fourier en una zona de 128 m (256²,
0.5 m por téxel) sumada al oleaje FFT:

```
∂h/∂t = K·φ     ∂φ/∂t = −g·h − p/ρ     K = |k|·tanh(|k|D),  ω² = gK
ẑ' = (ẑ + D̂)·e^{−iωΔt} − D̂      (paso exacto con presión p = ρ·g·d)
```

- El objeto es una **distribución de presión** (Havelock): calado d en su huella. La
  estela de Kelvin, las transversales y los anillos salen solos, con la dispersión real
  (la ecuación de onda anterior daba un cono de Mach de 30°, por encima de 19.47°).
- Paso fijo de 1/30 s con acumulador (independiente de los fps) e interpolación.
- Intermedios en float de dos canales: en half-float la ola a 20 m caía de 0.164 a
  0.058 m por truncado.
- La zona sigue al objetivo de la cámara a saltos de 8 téxeles; **pilotando se corre
  hacia popa** con la velocidad (estela de 62 → 100 m sin coste).

## 2. Forma del casco en una tabla

`horneaCasco` hornea la forma del barco activo en una textura de 64 estaciones × 32
alturas (semimanga, fondo, regala, manga máxima). Ningún shader lleva medidas de un
casco: añadir un barco = dar `forma { z0, z1, semimanga(t,y), fondo(t), regala(t) }`.
Marco del casco: +z proa, +x babor, y = 0 en la flotación.

`caladoCasco` (la presión) tiene tres términos:
1. **Hidrostático**: parábola en la manga, afinada en los extremos; calado según la
   velocidad (`tipo.calado(Fr)`: la sustentación lo quita al planear).
2. **Presión dinámica en la entrada**: K·U²/2g × pendiente con que sube el fondo mojado
   hacia proa (la del casco más la del trimado programado). K = 0.35. Ola de proa y
   sustentación de planeo.
3. **Hueco tras el espejo** al planear (largo 0.35 + 0.015·U²): seno y olas de aleta.

**Regla de oro (Tidewater):** la presión depende de la velocidad, **nunca de la
postura del barco**. El barco lee su propia ola con 2-4 fotogramas de retraso; un
calado que crece al hundirse cierra un bucle y realimenta la arfada.

## 3. Flotación con inercia

- Altura del agua en 5 puntos (centro, proa, popa, costados) = oleaje en CPU + onda
  local leída de la GPU (PBO + fence, sin bloquear; en Safari el fence se crea al
  empezar el fotograma siguiente: a mitad bloqueaba ~14 ms) + corrección de altura visible.
- **Adelanto por latencia**: la lectura llega ~155 ms tarde; se pide donde estará el
  barco (velocidad × retraso medido). Sin eso, a 30 kn, 2.4 m de desfase.
- **Osciladores amortiguados** por grado de libertad (`dinamicaBarco`):
  x'' = ω²(objetivo − x) − 2ζω(x' − ½·objetivo'). Periodos según la eslora (yate 12 m:
  ~2.8 s arfada/cabeceo, ~3.8 s balanceo), ζ mayor con la velocidad. Objetivo suavizado
  0.12 s antes de derivarlo (la lectura llega a escalones). Resultado en Brisa:
  barco/agua parado 1.08/1.23/1.55, a 30 kn 0.95/0.84/0.94.
- Asiento de planeo programado por velocidad (`tipo.asiento(Fr)` → trimado y alzado).
- `barco.rotation.order = 'YXZ'`: con XYZ el cabeceo giraba sobre la x del mundo.

## 4. Espuma y agua aireada de la simulación

Campo propio (`SIM_ESPUMA_FRAG`) transportado por las velocidades orbitales y la
corriente, conservativo (se concentra en crestas), con:
- generación por cambio de calado (solo si el casco se mueve contra el agua > 0.25
  m/s: si no, el cabeceo en calma dejaba un halo lechoso), chorro de hélice, estelas de
  la boya, crestas que rompen **fuera de la huella forzada** (su borde es empinado pero
  no rompe);
- vetas a lo largo del rumbo, disipación no lineal (la gruesa se va rápido, el encaje
  dura) y manchas fijas en el agua;
- en el render: velo, blanco desde poco aire, hervideros animados en la normal.

## 5. Rocío por contacto (como BoatSpray de Tidewater)

1. **Tramos**: 4 por costado de la roda a media eslora. Cada uno mira el nivel del agua
   en su sección *en el marco del casco* (oleaje sin la simulación local: el barco no
   debe ver su propio hueco) y se moja si pasa de la quilla; el contacto está donde el
   agua corta el costado (en un fondo en V planeando no es la flotación de diseño).
2. **Empuje**: el mayor entre costado en planta y fondo en V (V·(pendiente de quilla +
   trimado)/tan β). Respuestas de Tidewater por velocidad e impacto; pantocazos.
3. **Emisión** desde donde el agua corta el costado: 60 % de la velocidad del casco a
   lo largo, empuje hacia fuera y arriba, ±30 %; tope por fotograma; depósito de 3000.
4. **Tipos** (`TIPO_GOTA`): GRUMO (gota que a lo lejos se dibuja como racimo), LAMINA
   (abanico translúcido que se desgarra), BLANCA (agua blanca, siempre en racimo),
   BRUMA (sigue al aire). Planeando: cortina de agua blanca de todos los tramos y
   batido de popa detrás de la plataforma de baño.
5. **Choque** con casco y cabina (`chocaBarco`): sin él, 950 de 1546 partículas
   estaban dentro del yate. Lo que cae en cubierta se quita.
6. **Donde cae el rocío deja espuma** (`depositaImpactos`: puntos sumados ONE,ONE al
   campo de espuma).
7. **Chorro de hélices**: √(empuje/1000)·e^(−prof/0.45).

## 6. Reflejo y sombra del barco

- Reflejo: pasada aparte con clones espejados respecto a la flotación, en espacio de
  pantalla y desplazado por la normal, mezclado por Fresnel.
- **Sombra por mapa de sombra real** (`actualizaSombraBarco`): el barco dibujado desde
  el sol en una cámara ortográfica ajustada a su esfera, profundidad RGBA 1024², PCF 3×3
  en el agua. La aproximación caja + corte salía como un rectángulo suelto.
- Casillas `reflejoBarco` y `sombraBarco` (carpeta Flotación) para quitar las dos pasadas
  y ganar fps (~3 % al 72 % en la HD 6000). Sin reflejo, `uObjetos.x = 0.75` como fuera de
  cámara (también se va el de la boya); sin sombra, `uSombraBarcoMat` manda todo fuera del mapa.

## 7. Añadir un barco nuevo

Entrada en `TIPOS_BARCO` con `crea`, `forma`, `velas`, `helice`, `eslora`, `calado(Fr)`,
`presionDinamica`, `vMax`, `asiento(Fr)`, `helices`, `empujeMax`, `factorEstela`,
`radioRefl`; `preparaTipo` mide flotación, muestreo, cabina y tramos. Funde las mallas
estáticas por material (`aligeraVelero`, conserva `onBeforeCompile`) o el reflejo y la
sombra duplican las llamadas de dibujo.

## Errores que ya cometimos (no repetir)

- Leer el agua pegado al casco: lee su propia depresión y sale siempre en seco.
- Ruptura de la ola de proa en la simulación lineal: planeando no pasa de 0.1 de
  pendiente. Pintar una línea fija al barco como espuma barre toda la cuña.
- Efectos que dependen del tramo mojado en cada instante (bigotes, franja lateral): se
  encienden y apagan con el cabeceo; al usuario le molesta mucho. **Medir la
  estabilidad en el tiempo** (muestras cada 0.2 s) antes de entregar.
- Gotas de tamaño real: invisibles a 20 m; agrandadas siempre: bolas de cerca.
- Batido nacido bajo la plataforma: la atraviesa al subir.
- Parámetros que se pisan con la prueba (alzado activo en `__kelvin`).

## Cómo verificar

- Física: `arnes/mide-fluido.sh` (Kelvin, ola a 20 m, transversales, anillos,
  remolino, fase de la espuma). La prueba `faseEspuma` baja a ~0.22 por las manchas a
  propósito; sin ellas da 0.82.
- Escenas en Safari con `arnes/safari-sonda.mjs` y medidas en `medir`: ola a 20 m,
  estela visible, partículas dentro del casco, RMS barco/agua, series temporales.
- Comparar con vídeo de referencia: extraer fotogramas con un script Swift de
  AVFoundation (no hay ffmpeg) y capturar con encuadres parecidos.
