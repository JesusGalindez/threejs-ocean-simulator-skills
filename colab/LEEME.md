# ☁️ Jugar en la GPU de Google Colab (Cloud Gaming)

Si tu equipo tiene gráfica integrada y quieres mover el simulador en calidad **Alta** o **Ultra** (oleaje FFT `512²`, cielo `2048`, MSAA 4×, cáusticas fotónicas RGB `512²` y rayos volumétricos) con fluidez, puedes ejecutarlo dentro de la **GPU NVIDIA (T4 / L4 / A100)** de Google Colab y controlarlo en tiempo real desde Safari, Chrome o cualquier navegador.

[![Abrir en Google Colab](https://colab.research.google.com/assets/colab-badge.svg)](https://colab.research.google.com/github/JesusGalindez/threejs-ocean-simulator-skills/blob/main/colab/jugar-en-gpu.ipynb)

---

## Conexión rápida en 4 pasos

1. **Abre el notebook en Colab** haciendo clic en el botón de arriba o abriendo:
   `https://colab.research.google.com/github/JesusGalindez/threejs-ocean-simulator-skills/blob/main/colab/jugar-en-gpu.ipynb`
2. **Activa la GPU en Colab:**
   - En el menú superior ve a **Entorno de ejecución → Cambiar tipo de entorno de ejecución**.
   - En *Acelerador por hardware* elige **GPU T4** (gratuita) o **L4** (Colab Pro) y pulsa **Guardar**.
3. **Ejecuta las 3 celdas en orden:**
   - **Celda 1** (*Comprobar GPU y descargar el repositorio*): verifica `nvidia-smi` y clona este repo.
   - **Celda 2** (*Instalar Chromium + Vulkan/EGL + Cloudflare*): instala las librerías de GPU headless, Playwright y `cloudflared` (~1 minuto, solo una vez por sesión).
   - **Celda 3** (*Arrancar el simulador*): elige `CALIDAD` (`Ultra`), `RESOLUCION` (`1280x720` recomendada para máxima fluidez) y ejecútala.
4. **Conéctate desde tu navegador:**
   - Al terminar de arrancar, la Celda 3 mostrará un recuadro con el botón azul **▶ Abrir Océano FFT en tiempo real** y un enlace `https://xxxx.trycloudflare.com`.
   - Haz clic en ese enlace desde tu Mac (o cópialo a otro dispositivo). **No cierres ni detengas la Celda 3 mientras juegas.**

---

## Cómo se usa el cliente en tu navegador

### Controles de cámara y barco
| Entrada | Acción |
|---|---|
| Arrastrar clic izquierdo | Orbitar la cámara |
| Arrastrar clic derecho | Desplazar (pan) |
| Rueda / trackpad | Acercar y alejar |
| `W` / `S` o `↑` / `↓` | Velocidad del yate (con **Pilotar yate** activo) |
| `A` / `D` o `←` / `→` | Timón del yate |
| `H` (o botón **Panel H**) | Mostrar / ocultar el panel interno de `lil-gui` y el HUD |
| `⛶` | Pantalla completa |
| `▲` | Ocultar la barra superior de Cloud GPU para vista limpia |

### Barra superior de Cloud GPU
- **Telemetría en vivo:** muestra la GPU remota real (debe poner `Tesla T4` / `L4` / `NVIDIA`), los FPS internos de la simulación (`Sim`), los FPS del vídeo recibido (`Stream`) y la latencia (`Ping`).
- **Atajos de escena:** `Brisa`, `Caribe`, `Atardecer`, `Temporal`, `Noche`, `Sumergirse`, `Superficie` y `Pilotar yate`.
- **Calidad y resolución al vuelo:** cambia entre `Media` / `Alta` / `Ultra` y entre `720p` / `900p` / `1080p` sin reiniciar Colab.

### Dos modos de transmisión de vídeo
Puedes cambiar entre ambos en el desplegable de la barra superior:

| Modo | Qué transmite | Cuándo usarlo |
|---|---|---|
| **Pantalla + GUI** *(por defecto)* | Pestaña completa (mar + panel `lil-gui` + HUD) en JPEG binario por WebSocket sobre HTTPS | **Recomendado siempre al empezar.** Atraviesa cualquier firewall/NAT sin fallar y te permite tocar todos los deslizadores de `lil-gui`. |
| **WebRTC 60 fps** | Stream directo del `<canvas>` (`canvas.captureStream(60)`) por WebRTC | Ideal cuando ya tienes la escena lista y quieres **pilotar el yate o bucear** a máxima fluidez (cambia escenas desde la barra superior). Si el NAT de Colab bloquea UDP, vuelve automáticamente a *Pantalla + GUI* tras 6 s. |

---

## Cómo funciona por dentro

```
[Tu navegador (Mac)]  <== HTTPS / WebSocket / WebRTC (Cloudflare Tunnel) ==>  [colab/servidor.py en Colab]
                                                                                     │
                                                                    Playwright CDP + ANGLE Vulkan/EGL
                                                                                     ▼
                                                                   [Chromium headless en GPU NVIDIA T4/L4]
                                                                    └── oceano-fft-threejs.html (inalterado)
```

- `oceano-fft-threejs.html` **no se modifica**: `colab/servidor.py` lo sirve en memoria añadiendo al vuelo el pequeño gancho de telemetría/atajos (`window.__colab`) y WebRTC (`window.__colabRTC`).
- El servidor prueba automáticamente los perfiles GPU reales de Chromium (`ANGLE Vulkan`, `ANGLE EGL`, `EGL nativo`) y comprueba `UNMASKED_RENDERER_WEBGL` para verificar que se usa la NVIDIA de Colab y no SwiftShader.

---

## Solución de problemas

- **La insignia de GPU sale en naranja diciendo `SwiftShader`:**
  1. Comprueba que la GPU está activada en *Entorno de ejecución → Cambiar tipo de entorno de ejecución → GPU T4*.
  2. Revisa la salida de la Celda 2: debe haber instalado `libvulkan1` y registrado `/etc/vulkan/icd.d/nvidia_icd.json` si faltaba.
  3. Vuelve a ejecutar la Celda 3 y mira en el log qué perfil (`ANGLE Vulkan` / `ANGLE EGL`) detectó la NVIDIA.
- **Se queda en "Conectando…" o se corta al rato:**
  - Google Colab gratuito desconecta la máquina tras un periodo de inactividad o límite diario de GPU. Vuelve a ejecutar la Celda 3 (no hace falta repetir la Celda 2 salvo que el entorno se haya reiniciado).
- **WebRTC no conecta y vuelve a *Pantalla + GUI*:**
  - Es normal en redes corporativas o cuando el contenedor de Colab tiene NAT simétrico estricto. *Pantalla + GUI* a `720p` funciona siempre por HTTPS sobre `cloudflared`.
- **Quiero probar el servidor en otro equipo Linux/Mac con buena GPU (sin Colab):**
  ```bash
  pip install aiohttp playwright
  playwright install chromium
  python3 colab/servidor.py --calidad Ultra --ancho 1280 --alto 720
  # Abre http://127.0.0.1:7860 en tu navegador
  ```
