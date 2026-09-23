# ⛵ Velero Paramétrico Semántico 3D — Three.js

Velero moderno de gama alta construido **completamente con geometría procedural**
en Three.js: casco lofted por estaciones, cubierta de teca con pozo de cockpit
recortado, quilla con bulbo, timón, cabina aerodinámica, dos ruedas de gobierno,
mástil con dos órdenes de crucetas, botavara, velas como superficies de tela
subdivididas y jarcia real mediante `TubeGeometry`. Escena de estudio neutra con
cámara isométrica ortográfica, iluminación física PBR y exportación GLTF/GLB.

Cada componente es un nodo con **nombre semántico y metadatos** (`boat_hull`,
`boat_mast`, `boat_main_sail`…), pensado para segmentación, edición y
reconstrucción asistida por IA.

## Instalación y ejecución

```bash
npm install
npm run dev        # servidor de desarrollo
npm run build      # build de producción
npm run preview    # previsualizar el build
```

## Parámetros principales del modelo

Edítalos en `src/config/boatParameters.ts` (o pásalos a `new Sailboat({...})`):

| Parámetro        | Valor por defecto | Descripción                        |
|------------------|-------------------|------------------------------------|
| `length`         | 12.0 m            | eslora total                       |
| `beam`           | 3.7 m             | manga                              |
| `hullHeight`     | 2.1 m             | puntal en la maestra: regala → fondo del casco |
| `freeboard`      | 1.5 m             | francobordo en la maestra: flotación → regala |
| `draft`          | 2.0 m             | calado: flotación → fondo del bulbo |
| `mastHeight`     | 17.0 m            | altura del mástil sobre cubierta   |
| `boomLength`     | 5.0 m             | longitud de la botavara            |
| `mastStation`    | 0.52              | posición longitudinal del mástil   |
| `hullColor`      | `#f3f0e8`         | blanco gelcoat                     |
| `deckColor`      | `#b88752`         | teca cálida                        |
| `sailOpacity`   | 0.86              | transparencia de las velas         |
| `detailLevel`    | 2                 | 0 proxy · 1 low · 2 medium · 3 high |

Toda la geometría se deriva de estos parámetros: las curvas del plano de formas
viven en `src/boat/hullProfile.ts` (manga, arrufo, ascensión de la roda…) y casco,
cubierta, cabina y equipos las comparten.

## Línea de flotación

`y = 0` es la **flotación de diseño** (DWL) y el origen del barco está sobre ella,
en la maestra. Para ponerlo en el mar basta con `boat.position.y = alturaDelAgua`.

- La regala en la maestra queda a `freeboard`, el fondo del casco a
  `freeboard − hullHeight`, y el bulbo a `−draft`. El timón llega a `0,75 · draft`.
- La franja de flotación va 8 cm por encima de la DWL y el espejo entra 10 cm en el agua.
- Con los valores por defecto la carena del casco es de ~10,1 m³ (≈10,3 t en agua
  salada, más ~0,4 m³ de quilla) y la eslora en flotación ~9,7 m: un crucero de 12 m
  típico. Bajar `freeboard` hunde el mismo casco y lo hace más pesado.
- El interior se apoya en el suelo, a ~1,2 m bajo la regala (≈1,9 m de altura libre
  bajo la carroza); lo que cuelga de cubierta o carroza sigue a la regala.

## Estructura de archivos

```
src/
├── config/
│   └── boatParameters.ts        # parámetros centralizados + niveles LOD
├── materials/
│   └── boatMaterials.ts         # materiales PBR + texturas canvas (teca/tela)
├── boat/
│   ├── hullProfile.ts           # matemáticas: estaciones, manga, arrufo, rake
│   ├── Boat.ts                  # clase Sailboat(THREE.Group), ensamblaje
│   ├── Hull.ts                  # casco procedural lofted + franjas
│   ├── Deck.ts                  # cubierta con pozo de cockpit embutido
│   ├── Cabin.ts                 # carroza + cristales + escotillas
│   ├── Cockpit.ts               # bancos, mesa, consola, dos ruedas
│   ├── Keel.ts                  # quilla de perfiles hidrodinámicos + bulbo
│   ├── Rudder.ts                # timón de serie + mecha
│   ├── Mast.ts                  # mástil, crucetas, tamborete + puntos rig
│   ├── Boom.ts                  # botavara tubular
│   ├── Rigging.ts               # estay, backstay, obenques, escotas
│   ├── Sails.ts                 # mayor y foque como superficies de tela
│   ├── DeckEquipment.ts         # barandillas, winches, escotillas, áncla…
│   └── Interior.ts              # interior habitable (literas, salón, cocina, aseo)
├── cameras/
│   └── cameraPresets.ts         # ISO/frente/perfil/planta/popa/perspectiva + frameObject
├── studio/
│   └── Studio.ts                # renderer, luces, entorno, modos, export, loop
├── utils/
│   └── geometry.ts              # loftSections, makeTube, makeRibbon, grids, foil
├── App.tsx                      # UI de inspección
└── main.tsx
```

## Cómo modificar las dimensiones

1. Abre `src/config/boatParameters.ts`.
2. Cambia cualquier dimensión (p. ej. `length: 14`, `mastHeight: 19`).
3. Recarga: casco, cubierta, cabina, quilla, timón, jarcia y velas se
   reconstruyen de forma coherente desde el único parámetro.

La distribución fija (interior, herrajes, anclajes de la jarcia, quilla y timón)
está dibujada para un barco de referencia de 12 × 3,7 m (`REF_LENGTH`, `REF_BEAM`).
Con otra eslora o manga se estira en planta por `length / 12` y `beam / 3,7`; las
alturas nunca se escalan (una encimera sigue a 0,9 m del suelo). Crucetas, cadenotes,
winches y cornamusas siguen a la manga; la quilla y el timón, a la eslora; los
puntos de la botavara, a `boomLength`. Probado de 10 × 3,3 m a 15 × 4,5 m sin piezas
fuera del casco ni atravesando cubierta o carroza.

Para experimentos puntuales:

```ts
import { Sailboat } from './boat/Boat';
const boat = new Sailboat({ length: 14, beam: 4.1, hullColor: '#eef2f5' });
```

## Cámaras

Botones en el panel derecho: **ISO, Frente, Perfil, Planta, Popa, Perspectiva**.
ISO y las vistas ortogonales usan `OrthographicCamera`; Perspectiva cambia a
`PerspectiveCamera`. `frameObject()` (en `src/cameras/cameraPresets.ts`) calcula
siempre el *bounding box* real del modelo para que la punta del mástil, la roda,
la popa y el bulbo de la quilla nunca se recorten. `Restablecer cámara` vuelve a ISO.

## Interior habitable

El modelo incluye un interior completo y realista (`src/boat/Interior.ts`), construido
con las secciones interiores reales del casco:

- **Camarote de popa** bajo el cockpit: litera doble, cojines, armario.
- **Escalera de tambucho** con peldaños y guías, mamparo con la boca de bajada.
- **Cocina (estribor)**: encimera en L, fregadero con grifo, fogón de dos quemadores, frigorífico.
- **Mesa de cartas (babor)** con asiento, panel de instrumentos y pantalla emisiva.
- **Salón**: dos banquetas / literas piloto, mesa abatible sobre el palo de compresión,
  respaldos, arcones, pasillos centrales, pasamanos de techo.
- **Aseo** con inodoro marino, lavabo con grifo y tabiques; **armario de estribor**.
- **Camarote de proa en V**: cama en V con cojines, almohadas, estanterías, mamparo de cadenote.
- **Piso (sole)** continuo siguiendo el casco, registro de sentina e **iluminación cálida**
  (luces de techo emisivas + PointLights cálidos por estancia).

Usa el botón **“Ver interior (corte)”** del panel: retira cubierta, carroza, cockpit y
equipos dejando el casco y el interior al descubierto (las luces/pasamanos de techo se
ocultan con la carroza, como corresponde). También puedes conmutar individualmente
**Interior habitable**, **Cabina** o **Cubierta**. En modo normal, el interior se percibe
a través de las ventanas de la carroza.

## Modos de visualización

- **Estudio**: materiales PBR finales, entorno HDRI, sombras suaves.
- **Técnico**: material neutro plano de inspección.
- **Alambre (Wireframe)**: topología de todas las mallas.
- **Vista explotada**: separa casco, cubierta, cabina, cockpit, mástil, botavara,
  velas, quilla, timón y equipos.
- **Viento**: anima suavemente las velas (preparado para simulación de tela).
- Cada componente puede mostrarse/ocultarse individualmente.

## Exportar a GLB / GLTF

Panel derecho → **Exportar .glb** (binario, recomendado) o **Exportar .gltf**
(JSON). El exportador usa `GLTFExporter` y conserva la jerarquía semántica
(`boat_hull`, `boat_deck`, `boat_cabin`, `boat_mast`, `boat_boom`,
`boat_main_sail`, `boat_jib`, `boat_rigging`, `boat_keel`, `boat_rudder`…),
lista para glTF Validator, Blender, entrenamiento de visión o edición por IA.

## Preparado para IA / digital twin

- Nombres semánticos en cada nodo + `userData = { type, component, semanticClass, editable }`.
- Piezas independientes en `THREE.Group`: ocultar, transformar, reemplazar, animar.
- Geometría indexada regular, mallas instanciadas (barandillas), materiales compartidos.
- Hooks de animación ya cableados: `updateWind(t, s)`, `updateSails`, `updateSteering(angle)`.
- `Sailboat.components` y `Sailboat.explodeInfos` exponen el grafo para herramientas externas.

## Controles

- Arrastrar: orbitar · Rueda: zoom · Botón derecho / medio: pane.
