# Simulador de océano en three.js

Instrucciones para cualquier agente (Codex, Claude Code, Gemini/Antigravity, Cursor,
Windsurf…). Fuente única: `CLAUDE.md` la importa y `GEMINI.md` es un enlace a este
archivo. Se edita aquí.

## Qué hay

- `oceano-fft-threejs.html` — el simulador: un solo HTML para CodePen (three.js 0.160
  por importmap, WebGL2). Mar FFT, cielo físico con nubes, barcos pilotables,
  interacción del agua con los objetos.
- `yate/` — yate D50 Coupé procedural (`d50.js`) con su visor. Las fotos de referencia
  del fabricante no se publican: van en `yate/referencias/`, ignorada por git.
- `velero/` — velero de 12 m (TypeScript + Vite) que se incrusta en el HTML.
- `arnes/` — pruebas y mediciones (ver `arnes/LEEME.md`).
- `colab/` — ejecución remota estilo *cloud gaming* en la GPU de Google Colab (`servidor.py`, `cliente.html`, `jugar-en-gpu.ipynb`, guía en `colab/LEEME.md`).
- `docs/mejoras-oceano.md` — documento de diseño e historia del mar (parte es anterior al
  código actual; manda el código).

## Reglas que no se rompen

1. **Un solo archivo HTML** que se pega en CodePen: nada de módulos, CSS o JS aparte.
2. **Solo CDN** (`cdn.jsdelivr.net`) para three.js y sus addons.
3. **Todo en español**: comentarios, nombres y textos de interfaz.
4. **WebGL2 con render targets flotantes**; no quitar la comprobación de capacidades.
5. **`estimateHs()` replica el espectro del shader**: si se toca uno, se toca el otro.
6. Los bloques `VELERO:INICIO/FIN` y `YATE:INICIO/FIN` del HTML son generados: se editan
   `velero/src` o `yate/d50.js` y se regeneran con `node arnes/incrusta-velero.mjs` o
   `node arnes/incrusta-yate.mjs`.
7. **Nada visual se da por bueno sin verlo en GPU real y medirlo** (skill
   `verificar-en-gpu-real`).

## Skills

Carpeta única: `.agents/skills/` (formato Agent Skills: `SKILL.md` con `name` y
`description`). `.claude/skills`, `.codex/skills` y `.gemini/skills` son enlaces a ella.
Si tu agente no carga skills solo, abre el `SKILL.md` que corresponda antes de trabajar
en esa parte:

| Skill | Úsala para |
|---|---|
| [`cielo-y-nubes`](.agents/skills/cielo-y-nubes/SKILL.md) | cielo, atmósfera, sol y noche, nubes, sombra de nubes, tipos de cielo |
| [`oceano-realista`](.agents/skills/oceano-realista/SKILL.md) | oleaje FFT, espectro, color y brillo del agua, espuma, rendimiento del mar |
| [`agua-y-objetos`](.agents/skills/agua-y-objetos/SKILL.md) | flotación, estela, ola de proa, rocío, espuma de contacto, piloto, reflejo y sombra de barcos |
| [`yate-procedural`](.agents/skills/yate-procedural/SKILL.md) | modelar un barco por código desde fotos (fuera y dentro) e integrarlo en el mar |
| [`verificar-en-gpu-real`](.agents/skills/verificar-en-gpu-real/SKILL.md) | probar cualquier cambio visual o de coste: sonda en Safari, A/B, medidas, parpadeos, vídeo de referencia |

Si cambias algo de fondo en una de esas partes, actualiza su skill en el mismo cambio.
