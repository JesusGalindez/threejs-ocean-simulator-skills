<div align="center">

# 🌊 Simulador de océano en three.js

**Mar, cielo y barcos con base física en un solo archivo HTML, y las skills para agentes que explican cómo se hicieron.**

WebGL2 · three.js 0.160 · sin compilación · sin texturas · sin modelos 3D · listo para CodePen

[Read in English](README.md)

![Yate procedural planeando al atardecer](docs/img/yate-atardecer.jpg)

</div>

## Cómo abrirlo

Abre `oceano-fft-threejs.html` en un navegador de escritorio con WebGL2 (Safari,
Chrome, Edge, Firefox), o pégalo en el panel HTML de CodePen con los paneles CSS y JS
vacíos. Para servirlo en local:

```bash
python3 -m http.server 8000   # y abre http://localhost:8000/
```

**¿Tu equipo tiene gráfica integrada y quieres probarlo en Ultra?** Puedes ejecutarlo en la GPU de Google Colab estilo *cloud gaming* y jugarlo en tiempo real desde tu navegador: consulta la guía en [`colab/LEEME.md`](colab/LEEME.md) o ábrelo directo en [![Abrir en Colab](https://colab.research.google.com/assets/colab-badge.svg)](https://colab.research.google.com/github/JesusGalindez/threejs-ocean-simulator-skills/blob/main/colab/jugar-en-gpu.ipynb).

**Pilotar el yate:** en el panel *Escena* elige `barco → yate D50 de 15 m`, marca
`pilotar` y usa **W/S** o ↑/↓ para la velocidad y **A/D** o ←/→ para el timón.
Arrastra para orbitar, rueda para acercar, **H** oculta los controles.

## Calidad y GPU

Al abrirse mide la GPU unos segundos (el HUD dice *midiendo la GPU…*) y elige la
calidad sola, para que el mismo archivo vaya fluido en un portátil modesto y luzca en
una GPU potente:

| Calidad | Pensada para | Qué lleva |
|---|---|---|
| **Baja** | GPU integradas antiguas | oleaje FFT 128² en 2 cascadas, interacción 128², sin rayos de luz, sin reflejo ni sombra de barcos |
| **Media** | portátiles con gráfica integrada | oleaje 256² en 3 cascadas, cielo 1024, reflejo de barcos a media resolución |
| **Alta** | GPU dedicadas | cielo 2048, MSAA a resolución completa, encaje fino de la espuma, reflejo de barcos a resolución completa |
| **Ultra** | GPU potentes | lo de Alta con oleaje 512² (olas más finas de cerca) |

Baja y Media van con **tope de 30 fps** (ritmo estable) y **resolución dinámica**: el
render baja de resolución (100 % → 50 %) para sostener 30 fps; calibra los primeros
20 s y después cambia muy poco. Alta y Ultra pintan a resolución completa y sin tope.

- **Forzar una calidad:** `oceano-fft-threejs.html?calidad=Ultra` (o `Baja`, `Media`,
  `Alta`), o elegirla en el panel *Escena*; así se apaga la elección automática.
- **Ajuste fino:** en *controles avanzados → Rendimiento* están la resolución dinámica,
  los fps objetivo, el detalle de la interacción, el encaje fino y el reflejo a
  resolución completa. En *Escena* está el tope de 30 fps; en *Flotación y estela*,
  quitar el reflejo o la sombra de los barcos.

Medido en una Intel HD 6000 (MacBook Air 2015, Safari): elige Media y va a 30 fps
estables al 50-85 % de resolución según el mar. Los umbrales de Alta y Ultra (45 y 55
fps a resolución completa con MSAA) no se han probado en una GPU potente: si en tu
equipo elige mal, fuerza la calidad por la URL y abre un issue con los fps que ves.
El detalle de lo medido está en [`docs/plan-rendimiento.md`](docs/plan-rendimiento.md).

## Qué tiene

| | |
|---|---|
| ![Estela](docs/img/yate-estela.jpg) | ![Rocío lateral](docs/img/yate-costado.jpg) |
| ![Campo de cúmulos](docs/img/cumulos.jpg) | ![Cielo aborregado al atardecer](docs/img/atardecer-aborregado.jpg) |
| ![Temporal con lluvia](docs/img/temporal.jpg) | ![Noche de luna](docs/img/noche.jpg) |

**Mar** — oleaje FFT de Tessendorf en GPU con espectro de Elfouhaily en tres cascadas
sin solapar, mar de fondo, malla proyectada, rugosidad por varianza de pendiente,
Fresnel exacto, tipos de agua de Jerlov, cabrillas calibradas con la ley de Monahan,
rachas, lluvia, bruma y vista submarina con ventana de Snell, cáusticas y rayos de luz.

**Cielo** — atmósfera física (Rayleigh, Mie, ozono, sombra de la Tierra) horneada en un
mapa que comparten la cúpula y el reflejo del agua. Nubes volumétricas hechas como
individuos (cúmulos, estratocúmulos, altocúmulos, cirros, bancos en el horizonte) que
proyectan sombra sobre el mar. Tipos de cielo y regiones, del mediodía a la noche.

**Agua con objetos** — simulación local de ondas donde los barcos son campos de presión
(Havelock): la estela de Kelvin, la ola de proa y el hueco de popa salen de la física.
Los barcos flotan con inercia, lanzan rocío por contacto con el casco (lámina, gotas,
agua blanca, bruma) que choca con él, dejan agua aireada y espuma, se reflejan y
proyectan sombra real.

**Barcos** — un yate pilotable inspirado en el De Antonio D50 Coupé (casco, cubiertas,
timonera e interior completo), un velero de 12 m con piloto de vela y una lancha.

| | | |
|---|---|---|
| ![Modelo del yate](docs/img/yate-modelo.jpg) | ![Corte de los camarotes](docs/img/yate-interior.jpg) | ![Timonera](docs/img/yate-timonera.jpg) |

![Bajo el agua](docs/img/submarino.jpg)

## Skills para agentes

Cinco skills en [`.agents/skills`](.agents/skills) (formato Agent Skills) explican cómo se
hizo cada parte, los números que funcionaron y los errores que no hay que repetir. Están
enlazadas desde `.claude/skills`, `.codex/skills` y `.gemini/skills` e indexadas en
[`AGENTS.md`](AGENTS.md), así que las usan Claude Code, Codex, Gemini/Antigravity, Cursor
y los demás.

| Skill | Cubre |
|---|---|
| [`cielo-y-nubes`](.agents/skills/cielo-y-nubes/SKILL.md) | cielo físico y nubes volumétricas |
| [`oceano-realista`](.agents/skills/oceano-realista/SKILL.md) | oleaje FFT, color del agua, espuma, rendimiento |
| [`agua-y-objetos`](.agents/skills/agua-y-objetos/SKILL.md) | flotación, estela, rocío, espuma, sombra de los barcos |
| [`yate-procedural`](.agents/skills/yate-procedural/SKILL.md) | modelar un barco por código desde fotos, por fuera y por dentro |
| [`verificar-en-gpu-real`](.agents/skills/verificar-en-gpu-real/SKILL.md) | comprobar lo visual y el coste en GPU real |

## Estructura

```
oceano-fft-threejs.html   el simulador (un solo archivo)
yate/                     yate procedural (d50.js) y su visor
velero/                   generador del velero (TypeScript + Vite), incrustado en el HTML
arnes/                    pruebas y mediciones (ver arnes/LEEME.md)
docs/                     notas de diseño e imágenes
referencias/              referencias de terceros (MIT) para una futura playa
.agents/skills/           skills para agentes
```

Los bloques `VELERO` y `YATE` del HTML son generados: se edita `velero/src` o
`yate/d50.js` y se regenera con `node arnes/incrusta-velero.mjs` /
`node arnes/incrusta-yate.mjs`.

## Licencia

[MIT](LICENSE). Los archivos de `referencias/` conservan su propia licencia MIT.
