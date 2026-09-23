# Referencias de Three.js Awesome Graphics Agent Skills (costa, playa, submarino)

Copia parcial de <https://github.com/scottstts/Threejs-Awesome-Graphics-Agent-Skills>,
commit `d1cb23dcce6ea8ee4a60f6159daeb79d4b511dba` (2026-09-23), licencia MIT
(© 2026 Scott Sun, ver `LICENSE`). Los recursos de `ocean-beach-waves` traen además
su propio `THIRD_PARTY_LICENSES.md`.

Se guardó lo que **no** usa hoy el mar abierto de `oceano-fft-threejs.html` pero sí
servirá para la isla con playa. Lo que sí servía (Fresnel exacto) ya está aplicado en el
HTML; el resto de la skill de océano (cascadas, FFT, espuma por jacobiano, LOD) lo
cubre ya nuestra simulación.

**Ojo con el renderizador:** los ejemplos de costa y submarino son WebGPU + TSL
(`three/webgpu`, `three/tsl`) con compute shaders. Nuestro mar es WebGL2 con three
0.160 en un solo HTML: se usan como diseño y constantes medidas, no se pegan. El
ejemplo de piscina (`threejs-water-optics`) sí es WebGL2.

## Qué hay y para qué sirve en la playa

| Carpeta | Qué resuelve | Uso previsto |
|---|---|---|
| `skills/threejs-spectral-ocean/references/coastal-breaker-and-swash-ocean.md` | Contrato completo de la orilla: campo de olas por bandas, costa como SDF + tablas por longitud de arco, cadena de *swash* (aguas someras) normal a la costa, espuma persistente (rompiente y película), geometría que sigue a la cámara, óptica arena/agua | **Leer primero.** Guía para encajar la isla: cómo pasar el nivel del mar abierto a la franja de orilla |
| `skills/threejs-spectral-ocean/examples/coastal-breaker-ocean/` | Implementación de lo anterior (WebGPU/TSL): `coast.js` (SDF de tierra firme e isla), `chain.js` (swash que conserva volumen), `foam.js`, `wave-field.js` | Modelo para la rompiente y el vaivén sobre la arena |
| `skills/threejs-spectral-ocean/examples/ocean-beach-waves/` + `assets/ocean-beach-waves/` | Playa con solver de volúmenes finitos que preserva positividad (WASM + estado inicial de 2 MB), arena mojada, espuma advectada, óptica de película fina, salpicadura contra rocas | Alternativa más física si la playa necesita agua que avance y se retire de verdad |
| `skills/threejs-spectral-ocean/examples/submerged-snell-ocean/` | Cámara bajo el agua: Fresnel exacto por los dos lados, ventana de Snell, reflexión total interna, cáusticas por área diferencial, rayos de luz, absorción del medio, fondo marino | Si se quiere bucear junto a la isla; `optical-constants.ts` y `caustics.ts` sirven también para el agua somera |
| `skills/threejs-water-optics/` | Agua acotada (WebGL2): superficie analítica con normales compartidas, absorción Beer-Lambert, cáusticas, refracción en pantalla | Lagunas o pozas de la isla; la absorción por espesor sirve para el agua somera sobre la arena |
| `example-gallery/.../scene.js` | Montaje mínimo de cada ejemplo (cámara, cielo, bucle) | Ver cómo se instancia cada sistema |

## Datos que conviene conservar al integrar la isla

- Mezcla agua/arena por la **columna de agua real**, no por un calco en pantalla:
  `waterMask = smoothstep(0.025, 0.09, max(superficieY - terrenoY, 0))`.
- Bajo el agua somera: refracción hacia el fondo con cociente `0.752`, transmisión
  `exp(-(0.25, 0.04, 0.02) · recorrido)` y dos muestras capilares para las cáusticas.
- Espuma: la de mar abierto domina lejos; la de película, parametrizada a lo largo de la
  orilla, persiste sobre la arena mojada. Reconstruirla cada fotograma pierde las vetas.
- Normales de la arena filtradas por derivadas: sin eso centellean en rasante.
