<div align="center">

# 🌊 three.js Ocean Simulator

**Physically based ocean, sky and boats in a single HTML file — plus the agent skills to build them.**

WebGL2 · three.js 0.160 · no build step · no textures · no 3D assets · CodePen-ready

[Leer en español](README.es.md)

![Procedural yacht planing at sunset](docs/img/yate-atardecer.jpg)

</div>

## Run it

Open `oceano-fft-threejs.html` in a desktop browser with WebGL2 (Safari, Chrome, Edge,
Firefox), or paste it into the HTML panel of CodePen with the CSS and JS panels empty.
To serve it locally:

```bash
python3 -m http.server 8000   # then open http://localhost:8000/
```

**Pilot the yacht:** in the *Escena* panel choose `barco → yate D50 de 15 m`, tick
`pilotar`, then **W/S** or ↑/↓ for speed and **A/D** or ←/→ to steer. Drag to orbit,
scroll to zoom, **H** hides the controls.

## What's inside

| | |
|---|---|
| ![Wake](docs/img/yate-estela.jpg) | ![Side spray](docs/img/yate-costado.jpg) |
| ![Cumulus field](docs/img/cumulos.jpg) | ![Altocumulus at dusk](docs/img/atardecer-aborregado.jpg) |
| ![Storm with rain](docs/img/temporal.jpg) | ![Moonlit night](docs/img/noche.jpg) |

**Ocean** — Tessendorf FFT waves on the GPU with an Elfouhaily spectrum in three
non-overlapping cascades, swell, projected-grid mesh, slope-variance (LEAN) roughness,
exact Fresnel, Jerlov water types, whitecaps calibrated with Monahan's law, wind gusts,
rain, sea haze, and an underwater view with Snell's window, caustics and god rays.

**Sky** — physical atmosphere (Rayleigh, Mie, ozone, Earth's shadow) baked into a map
shared by the dome and the water reflections. Volumetric clouds built as individuals —
cumulus, stratocumulus, altocumulus, cirrus, horizon banks — that cast shadows on the
sea. Presets by sky type and climate region, day to moonlit night.

**Water ↔ objects** — a local linear wave simulation where boats are pressure fields
(Havelock): Kelvin wakes, bow waves and transom hollows emerge from the physics. Boats
float with inertia (damped heave, pitch and roll), throw spray from hull contact
(sheets, drops, white water, mist) that collides with the hull, leave aerated water and
foam, reflect in the water and cast real shadow-mapped shadows.

**Boats** — a pilotable procedural yacht modelled after the De Antonio D50 Coupé
(hull, decks, wheelhouse and a full interior), a 12 m sailboat with a sail-trimming
autopilot, and a small launch.

| | | |
|---|---|---|
| ![Yacht model](docs/img/yate-modelo.jpg) | ![Cabins cutaway](docs/img/yate-interior.jpg) | ![Wheelhouse](docs/img/yate-timonera.jpg) |

![Underwater](docs/img/submarino.jpg)

## Agent skills

Five skills in [`.agents/skills`](.agents/skills) (Agent Skills format) explain how each
part was built, the numbers that worked and the mistakes not to repeat. They are linked
from `.claude/skills`, `.codex/skills` and `.gemini/skills`, and indexed in
[`AGENTS.md`](AGENTS.md), so Claude Code, Codex, Gemini/Antigravity, Cursor and others
can use them.

| Skill | Covers |
|---|---|
| [`cielo-y-nubes`](.agents/skills/cielo-y-nubes/SKILL.md) | physical sky and volumetric clouds |
| [`oceano-realista`](.agents/skills/oceano-realista/SKILL.md) | FFT ocean, water shading, foam, performance |
| [`agua-y-objetos`](.agents/skills/agua-y-objetos/SKILL.md) | flotation, wakes, spray, foam, boat shadows |
| [`yate-procedural`](.agents/skills/yate-procedural/SKILL.md) | modelling a boat in code from photos, inside and out |
| [`verificar-en-gpu-real`](.agents/skills/verificar-en-gpu-real/SKILL.md) | verifying visuals and cost on a real GPU |

## Repository layout

```
oceano-fft-threejs.html   the simulator (single file)
yate/                     procedural yacht (d50.js) and its standalone viewer
velero/                   sailboat generator (TypeScript + Vite), embedded in the HTML
arnes/                    test and measurement harness (see arnes/LEEME.md)
docs/                     design notes and images
referencias/              MIT-licensed third-party references for a future beach
.agents/skills/           agent skills
```

The `VELERO` and `YATE` blocks inside the HTML are generated: edit `velero/src` or
`yate/d50.js` and run `node arnes/incrusta-velero.mjs` / `node arnes/incrusta-yate.mjs`.

## Notes

- Code comments and UI are in Spanish.
- Developed and measured on a 2015 MacBook (Intel HD 6000); the *Media* quality preset
  targets 30 fps there with dynamic resolution. Faster GPUs can use *Alta* or *Ultra*.
- The yacht is an independent fan model. It is not affiliated with or endorsed by
  De Antonio Yachts; the name refers to the real boat it was modelled after.
- Some ideas for the boat–water interaction come from
  [Tidewater](https://github.com/dgreenheck/tidewater) by Daniel Greenheck (MIT).

## License

[MIT](LICENSE). Files in `referencias/` keep their own MIT license.
