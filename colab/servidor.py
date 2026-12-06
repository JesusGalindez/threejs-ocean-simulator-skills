#!/usr/bin/env python3
"""
Servidor de cloud gaming para el simulador de océano (oceano-fft-threejs.html).

Ejecuta el simulador dentro de Chromium con aceleración GPU real (NVIDIA T4/L4/A100
en Google Colab vía Vulkan/EGL, o GPU local en macOS/Linux) y transmite la imagen
en tiempo real a cualquier navegador con control completo de ratón, rueda, teclado,
GUI y atajos rápidos.

Modos de vídeo:
  - 'cdp'    : Page.startScreencast en JPEG binario sobre WebSocket (captura canvas
               + lil-gui + HUD; funciona siempre a través de túneles HTTPS como
               cloudflared sin problemas de NAT/UDP).
  - 'webrtc' : canvas.captureStream(60) directo por WebRTC (60 fps fluidos para
               pilotar/bucear; si el NAT bloquea UDP, el cliente vuelve solo a CDP).
"""

import argparse
import asyncio
import base64
import json
import os
import platform
import shutil
import sys
import time
from pathlib import Path

from aiohttp import web, WSMsgType
from playwright.async_api import async_playwright

RAIZ_REPO = Path(__file__).resolve().parent.parent
DIR_COLAB = Path(__file__).resolve().parent
ANCLA_HTML = "document.getElementById('boot').remove();"

# Gancho inyectado SOLO en memoria al servir /sim/oceano-fft-threejs.html.
# El archivo original oceano-fft-threejs.html no se modifica nunca.
GANCHO_COLAB = r"""
/* ===== GANCHO CLOUD GAMING COLAB (inyectado al vuelo) ===== */
if (typeof autoCal !== 'undefined') autoCal.fase = -1;
window.__colab = {
  gpuInfo() {
    try {
      const gl = renderer.getContext();
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      return {
        renderer: ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
        vendor: ext ? gl.getParameter(ext.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR),
      };
    } catch (e) {
      return { renderer: 'desconocida', vendor: '' };
    }
  },
  estado() {
    const g = this.gpuInfo();
    return {
      fps: document.getElementById('hFps')?.textContent || '—',
      hs: typeof hsValue === 'number' ? hsValue.toFixed(2) + ' m' : '—',
      calidad: actions?.calidad || '—',
      preajuste: actions?.preajuste || '—',
      buceo: !!P?.buceo,
      pilotar: !!P?.pilotar,
      tipoBarco: P?.tipoBarco || 'velero',
      renderer: g.renderer,
      vendor: g.vendor,
    };
  },
  accion(nombre, valor) {
    if (nombre === 'preajuste' && typeof applyPreset === 'function') {
      actions.preajuste = valor;
      applyPreset(valor);
      gui.controllersRecursive().forEach(c => c.updateDisplay());
    } else if (nombre === 'calidad' && typeof aplicaCalidad === 'function') {
      actions.calidad = valor;
      aplicaCalidad(valor);
      gui.controllersRecursive().forEach(c => c.updateDisplay());
    } else if (nombre === 'sumergirse' && actions?.sumergirse) {
      actions.sumergirse();
    } else if (nombre === 'superficie') {
      P.buceo = false;
      actions.reiniciarCamara();
      gui.controllersRecursive().forEach(c => c.updateDisplay());
    } else if (nombre === 'pilotar') {
      if (P.tipoBarco !== 'yate') {
        P.tipoBarco = 'yate';
        ponBarco('yate');
      }
      P.pilotar = valor !== undefined ? !!valor : !P.pilotar;
      P.buceo = false;
      const hp = document.getElementById('hPiloto');
      if (hp) hp.hidden = !P.pilotar;
      gui.controllersRecursive().forEach(c => c.updateDisplay());
    } else if (nombre === 'gui') {
      const oculto = gui._hidden;
      if (oculto) gui.show(); else gui.hide();
      const hud = document.getElementById('hud');
      if (hud) hud.hidden = !oculto;
    } else if (nombre === 'tonemapping') {
      P.tonemapping = valor;
      syncUniforms();
      gui.controllersRecursive().forEach(c => c.updateDisplay());
    }
    return this.estado();
  },
};

window.__colabRTC = {
  pc: null,
  colaIce: [],
  cerrar() {
    if (this.pc) {
      try { this.pc.close(); } catch (_) {}
      this.pc = null;
    }
    this.colaIce = [];
  },
  async crearOferta(fps = 60) {
    this.cerrar();
    const pc = new RTCPeerConnection({
      iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' },
      ],
    });
    this.pc = pc;
    pc.onicecandidate = (ev) => {
      if (ev.candidate) {
        this.colaIce.push(ev.candidate.toJSON());
        if (typeof window.__colabEnviarIce === 'function') {
          window.__colabEnviarIce(ev.candidate.toJSON());
        }
      }
    };
    const stream = renderer.domElement.captureStream(fps);
    for (const track of stream.getVideoTracks()) {
      const sender = pc.addTrack(track, stream);
      try {
        const params = sender.getParameters();
        if (!params.encodings) params.encodings = [{}];
        params.encodings[0].maxBitrate = 8_000_000;
        params.encodings[0].maxFramerate = fps;
        await sender.setParameters(params);
      } catch (_) {}
    }
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    return { sdp: pc.localDescription.sdp, type: pc.localDescription.type };
  },
  async aplicarRespuesta(desc) {
    if (!this.pc) return;
    await this.pc.setRemoteDescription(new RTCSessionDescription(desc));
  },
  async agregarIce(cand) {
    if (!this.pc || !cand) return;
    try { await this.pc.addIceCandidate(new RTCIceCandidate(cand)); } catch (_) {}
  },
};
"""


def perfiles_gpu():
    """Perfiles de lanzamiento de Chromium en orden de preferencia según SO."""
    base = [
        "--headless=new",
        "--no-sandbox",
        "--disable-setuid-sandbox",
        "--disable-dev-shm-usage",
        "--ignore-gpu-blocklist",
        "--enable-webgl",
        "--enable-webgl2",
        "--disable-background-timer-throttling",
        "--disable-backgrounding-occluded-windows",
        "--disable-renderer-backgrounding",
        "--autoplay-policy=no-user-gesture-required",
    ]
    if platform.system() == "Darwin":
        return [
            ("macOS ANGLE/Metal", base + ["--use-gl=angle", "--use-angle=metal"]),
            ("macOS default", base),
        ]
    # Linux / Google Colab (NVIDIA Tesla T4, L4, A100, V100 sin X11)
    return [
        ("ANGLE Vulkan (NVIDIA)", base + [
            "--use-gl=angle", "--use-angle=vulkan", "--enable-features=Vulkan",
            "--disable-gpu-sandbox", "--enable-unsafe-webgpu",
        ]),
        ("ANGLE EGL (NVIDIA)", base + [
            "--use-gl=angle", "--use-angle=gl-egl", "--disable-gpu-sandbox",
        ]),
        ("EGL nativo", base + [
            "--use-gl=egl", "--disable-gpu-sandbox",
        ]),
        ("Vulkan directo", base + [
            "--enable-features=Vulkan", "--disable-gpu-sandbox",
        ]),
        ("Software fallback", base),
    ]


def es_software_renderer(nombre: str) -> bool:
    n = (nombre or "").lower()
    return any(tok in n for tok in ("swiftshader", "llvmpipe", "softpipe", "basic render"))


class MotorCloud:
    def __init__(self, ancho: int, alto: int, calidad: str, jpeg: int, puerto: int, chrome: str | None):
        self.ancho = ancho
        self.alto = alto
        self.calidad = calidad
        self.jpeg = jpeg
        self.puerto = puerto
        self.chrome = chrome

        self.pw = None
        self.browser = None
        self.context = None
        self.page = None
        self.cdp = None
        self.gpu_renderer = "desconocida"
        self.gpu_vendor = ""
        self.perfil_usado = ""

        self.clientes: set[web.WebSocketResponse] = set()
        self.modo_cliente: dict[web.WebSocketResponse, str] = {}
        self.screencast_activo = False
        self.enviando_frame = False
        self.ultimo_frame_ts = 0.0
        self.frames_enviados = 0
        self.fps_stream = 0.0
        self._t_fps = time.monotonic()
        self._lock_cdp = asyncio.Lock()

    async def iniciar(self):
        self.pw = await async_playwright().start()
        launch_extra = {}
        if self.chrome:
            launch_extra["executable_path"] = self.chrome

        elegido = None
        for nombre, args in perfiles_gpu():
            print(f"[GPU] Probando perfil: {nombre}...", flush=True)
            browser = None
            try:
                browser = await self.pw.chromium.launch(headless=True, args=args, **launch_extra)
                ctx = await browser.new_context(viewport={"width": 320, "height": 200}, device_scale_factor=1)
                pg = await ctx.new_page()
                info = await pg.evaluate("""() => {
                    const c = document.createElement('canvas');
                    const gl = c.getContext('webgl2');
                    if (!gl) return { ok: false, renderer: 'SIN WEBGL2', vendor: '' };
                    const ext = gl.getExtension('WEBGL_debug_renderer_info');
                    return {
                        ok: true,
                        renderer: ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
                        vendor: ext ? gl.getParameter(ext.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR),
                    };
                }""")
                await ctx.close()
                print(f"      -> WebGL2={info['ok']} | Renderer: {info['renderer']}", flush=True)
                if info["ok"] and not es_software_renderer(info["renderer"]):
                    elegido = (nombre, browser, info)
                    break
                if elegido is None and info["ok"]:
                    elegido = (nombre, browser, info)
                else:
                    await browser.close()
            except Exception as e:
                print(f"      -> Falló ({e})", flush=True)
                if browser:
                    try:
                        await browser.close()
                    except Exception:
                        pass

        if not elegido:
            raise RuntimeError("No se pudo arrancar Chromium con WebGL2.")

        self.perfil_usado, self.browser, info = elegido
        self.gpu_renderer = info["renderer"]
        self.gpu_vendor = info["vendor"]

        if es_software_renderer(self.gpu_renderer):
            print("\n[AVISO] Chromium cayó en renderizado por software (SwiftShader).", flush=True)
            print("        En Colab comprueba: Entorno de ejecución -> Cambiar tipo -> GPU (T4/L4)", flush=True)
            print("        y que libvulkan1 / mesa-vulkan-drivers estén instalados.\n", flush=True)
        else:
            print(f"\n[OK] GPU hardware activa: {self.gpu_renderer} ({self.perfil_usado})\n", flush=True)

        self.context = await self.browser.new_context(
            viewport={"width": self.ancho, "height": self.alto},
            device_scale_factor=1,
        )
        self.page = await self.context.new_page()
        self.page.on("console", lambda m: print(f"[Navegador:{m.type}] {m.text}", flush=True) if m.type == "error" else None)
        self.page.on("pageerror", lambda e: print(f"[PageError] {e}", flush=True))

        # Puente ICE desde la página en Colab hacia los clientes WebRTC
        await self.page.expose_function("__colabEnviarIce", self._on_ice_remoto)

        url = f"http://127.0.0.1:{self.puerto}/sim/oceano-fft-threejs.html?calidad={self.calidad}"
        print(f"[Simulador] Cargando {url} ({self.ancho}x{self.alto})...", flush=True)
        await self.page.goto(url, wait_until="domcontentloaded", timeout=60000)
        await self.page.wait_for_function("() => !!window.__colab", timeout=60000)
        # Asegura resolución completa sin tope en GPU potente
        if not es_software_renderer(self.gpu_renderer):
            await self.page.evaluate("""() => {
                if (typeof P !== 'undefined') { P.tope30 = false; P.resolucionDinamica = false; }
            }""")
        self.cdp = await self.context.new_cdp_session(self.page)
        self.cdp.on("Page.screencastFrame", lambda p: asyncio.create_task(self._on_screencast_frame(p)))
        print("[Simulador] Listo para recibir conexiones.", flush=True)

    async def cerrar(self):
        await self.detener_screencast()
        if self.browser:
            await self.browser.close()
        if self.pw:
            await self.pw.stop()

    async def _on_ice_remoto(self, candidato):
        msg = json.dumps({"tipo": "rtc_ice", "candidato": candidato})
        for ws in list(self.clientes):
            if self.modo_cliente.get(ws) == "webrtc" and not ws.closed:
                try:
                    await ws.send_str(msg)
                except Exception:
                    pass

    async def actualizar_screencast(self):
        necesita = any(self.modo_cliente.get(ws) == "cdp" for ws in self.clientes if not ws.closed)
        if necesita and not self.screencast_activo:
            await self.iniciar_screencast()
        elif not necesita and self.screencast_activo:
            await self.detener_screencast()

    async def iniciar_screencast(self):
        async with self._lock_cdp:
            if self.screencast_activo or not self.cdp:
                return
            await self.cdp.send("Page.startScreencast", {
                "format": "jpeg",
                "quality": self.jpeg,
                "maxWidth": self.ancho,
                "maxHeight": self.alto,
                "everyNthFrame": 1,
            })
            self.screencast_activo = True
            self.frames_enviados = 0
            self._t_fps = time.monotonic()

    async def detener_screencast(self):
        async with self._lock_cdp:
            if not self.screencast_activo or not self.cdp:
                return
            try:
                await self.cdp.send("Page.stopScreencast")
            except Exception:
                pass
            self.screencast_activo = False

    async def _on_screencast_frame(self, params: dict):
        sid = params.get("sessionId")
        data_b64 = params.get("data", "")
        destinos = [ws for ws in list(self.clientes) if self.modo_cliente.get(ws) == "cdp" and not ws.closed]
        if destinos and data_b64:
            raw = base64.b64decode(data_b64)
            await asyncio.gather(*(ws.send_bytes(raw) for ws in destinos), return_exceptions=True)
            self.frames_enviados += 1
            ahora = time.monotonic()
            dt = ahora - self._t_fps
            if dt >= 1.0:
                self.fps_stream = self.frames_enviados / dt
                self.frames_enviados = 0
                self._t_fps = ahora
        if sid is not None and self.cdp:
            try:
                await self.cdp.send("Page.screencastFrameAck", {"sessionId": sid})
            except Exception:
                pass

    async def redimensionar(self, ancho: int, alto: int):
        ancho = max(640, min(1920, int(ancho)))
        alto = max(360, min(1080, int(alto)))
        if ancho == self.ancho and alto == self.alto:
            return
        self.ancho, self.alto = ancho, alto
        estaba = self.screencast_activo
        if estaba:
            await self.detener_screencast()
        await self.page.set_viewport_size({"width": ancho, "height": alto})
        if estaba:
            await self.iniciar_screencast()

    async def cambiar_jpeg(self, calidad_jpeg: int):
        self.jpeg = max(35, min(95, int(calidad_jpeg)))
        if self.screencast_activo:
            await self.detener_screencast()
            await self.iniciar_screencast()

    async def despachar_raton(self, d: dict):
        if not self.cdp:
            return
        tipo_map = {"move": "mouseMoved", "down": "mousePressed", "up": "mouseReleased"}
        t = tipo_map.get(d.get("accion"))
        if not t:
            return
        btn_map = {0: "left", 1: "middle", 2: "right"}
        btn = btn_map.get(d.get("boton", 0), "none") if t != "mouseMoved" else "none"
        x = max(0.0, min(float(self.ancho), float(d.get("x", 0)) * self.ancho))
        y = max(0.0, min(float(self.alto), float(d.get("y", 0)) * self.alto))
        payload = {
            "type": t,
            "x": x,
            "y": y,
            "button": btn,
            "buttons": int(d.get("botones", 0)),
            "clickCount": 1 if t in ("mousePressed", "mouseReleased") else 0,
        }
        await self.cdp.send("Input.dispatchMouseEvent", payload)

    async def despachar_rueda(self, d: dict):
        if not self.cdp:
            return
        x = max(0.0, min(float(self.ancho), float(d.get("x", 0.5)) * self.ancho))
        y = max(0.0, min(float(self.alto), float(d.get("y", 0.5)) * self.alto))
        await self.cdp.send("Input.dispatchMouseEvent", {
            "type": "mouseWheel",
            "x": x,
            "y": y,
            "deltaX": float(d.get("dx", 0)),
            "deltaY": float(d.get("dy", 0)),
        })

    async def despachar_tecla(self, d: dict):
        if not self.cdp:
            return
        accion = d.get("accion")
        t = "keyDown" if accion == "down" else "keyUp"
        key = str(d.get("key", ""))
        code = str(d.get("code", ""))
        kc = int(d.get("keyCode", 0))
        payload = {
            "type": t,
            "key": key,
            "code": code,
            "windowsVirtualKeyCode": kc,
            "nativeVirtualKeyCode": kc,
        }
        if t == "keyDown" and len(key) == 1:
            payload["text"] = key
        await self.cdp.send("Input.dispatchKeyEvent", payload)

    async def estado(self) -> dict:
        if not self.page:
            return {}
        try:
            est = await self.page.evaluate("() => window.__colab ? window.__colab.estado() : {}")
        except Exception:
            est = {}
        est.update({
            "ancho": self.ancho,
            "alto": self.alto,
            "jpeg": self.jpeg,
            "fpsStream": round(self.fps_stream, 1),
            "software": es_software_renderer(self.gpu_renderer),
            "perfil": self.perfil_usado,
        })
        return est


def crear_app(motor: MotorCloud) -> web.Application:
    app = web.Application()

    async def index(_req):
        return web.FileResponse(DIR_COLAB / "cliente.html")

    async def sim_html(_req):
        ruta = RAIZ_REPO / "oceano-fft-threejs.html"
        html = ruta.read_text(encoding="utf-8")
        if html.count(ANCLA_HTML) != 1:
            return web.Response(status=500, text="Ancla de inyección no encontrada en oceano-fft-threejs.html")
        inyectado = html.replace(ANCLA_HTML, ANCLA_HTML + GANCHO_COLAB, 1)
        return web.Response(text=inyectado, content_type="text/html", charset="utf-8")

    async def api_estado(_req):
        return web.json_response(await motor.estado())

    async def ws_handler(req):
        ws = web.WebSocketResponse(max_msg_size=8 * 1024 * 1024)
        await ws.prepare(req)
        motor.clientes.add(ws)
        motor.modo_cliente[ws] = "cdp"
        print(f"[Cliente] Conectado ({len(motor.clientes)} activos)", flush=True)

        await ws.send_str(json.dumps({"tipo": "estado", "datos": await motor.estado()}))
        await motor.actualizar_screencast()

        async def bucle_telemetria():
            while not ws.closed:
                await asyncio.sleep(1.2)
                if ws.closed:
                    break
                try:
                    await ws.send_str(json.dumps({"tipo": "estado", "datos": await motor.estado()}))
                except Exception:
                    break

        tarea_tel = asyncio.create_task(bucle_telemetria())
        try:
            async for msg in ws:
                if msg.type != WSMsgType.TEXT:
                    continue
                try:
                    d = json.loads(msg.data)
                except Exception:
                    continue
                tipo = d.get("tipo")
                if tipo == "raton":
                    await motor.despachar_raton(d)
                elif tipo == "rueda":
                    await motor.despachar_rueda(d)
                elif tipo == "tecla":
                    await motor.despachar_tecla(d)
                elif tipo == "ping":
                    await ws.send_str(json.dumps({"tipo": "pong", "t": d.get("t", 0)}))
                elif tipo == "modo":
                    nuevo = d.get("modo", "cdp")
                    motor.modo_cliente[ws] = nuevo
                    if nuevo == "webrtc":
                        await motor.actualizar_screencast()
                        try:
                            offer = await motor.page.evaluate("() => window.__colabRTC.crearOferta(60)")
                            await ws.send_str(json.dumps({"tipo": "rtc_oferta", "oferta": offer}))
                        except Exception as e:
                            motor.modo_cliente[ws] = "cdp"
                            await ws.send_str(json.dumps({"tipo": "error", "mensaje": f"WebRTC no disponible: {e}"}))
                            await motor.actualizar_screencast()
                    else:
                        try:
                            await motor.page.evaluate("() => window.__colabRTC.cerrar()")
                        except Exception:
                            pass
                        await motor.actualizar_screencast()
                elif tipo == "rtc_respuesta":
                    await motor.page.evaluate("(r) => window.__colabRTC.aplicarRespuesta(r)", d.get("respuesta"))
                elif tipo == "rtc_ice":
                    await motor.page.evaluate("(c) => window.__colabRTC.agregarIce(c)", d.get("candidato"))
                elif tipo == "accion":
                    nom = d.get("nombre")
                    val = d.get("valor")
                    if nom == "resolucion" and isinstance(val, str) and "x" in val:
                        w, h = val.split("x", 1)
                        await motor.redimensionar(int(w), int(h))
                    elif nom == "jpeg":
                        await motor.cambiar_jpeg(int(val))
                    else:
                        await motor.page.evaluate("([n, v]) => window.__colab.accion(n, v)", [nom, val])
                    await ws.send_str(json.dumps({"tipo": "estado", "datos": await motor.estado()}))
        finally:
            tarea_tel.cancel()
            motor.clientes.discard(ws)
            motor.modo_cliente.pop(ws, None)
            if not any(m == "webrtc" for m in motor.modo_cliente.values()):
                try:
                    await motor.page.evaluate("() => window.__colabRTC && window.__colabRTC.cerrar()")
                except Exception:
                    pass
            await motor.actualizar_screencast()
            print(f"[Cliente] Desconectado ({len(motor.clientes)} activos)", flush=True)
        return ws

    app.router.add_get("/", index)
    app.router.add_get("/favicon.ico", lambda _r: web.Response(status=204))
    app.router.add_get("/sim/oceano-fft-threejs.html", sim_html)
    app.router.add_static("/sim/", RAIZ_REPO, show_index=False)
    app.router.add_get("/api/estado", api_estado)
    app.router.add_get("/ws", ws_handler)
    return app


async def main_async(args):
    motor = MotorCloud(args.ancho, args.alto, args.calidad, args.jpeg, args.puerto, args.chrome)
    app = crear_app(motor)
    runner = web.AppRunner(app)
    await runner.setup()
    site = web.TCPSite(runner, args.host, args.puerto)
    await site.start()
    print(f"[HTTP] Servidor escuchando en http://{args.host}:{args.puerto}", flush=True)

    try:
        await motor.iniciar()
        while True:
            await asyncio.sleep(3600)
    except (KeyboardInterrupt, asyncio.CancelledError):
        pass
    finally:
        await motor.cerrar()
        await runner.cleanup()


def main():
    p = argparse.ArgumentParser(description="Servidor cloud gaming para Océano FFT en GPU")
    p.add_argument("--host", default="127.0.0.1")
    p.add_argument("--puerto", type=int, default=7860)
    p.add_argument("--ancho", type=int, default=1280)
    p.add_argument("--alto", type=int, default=720)
    p.add_argument("--calidad", default="Ultra", choices=["Baja", "Media", "Alta", "Ultra"])
    p.add_argument("--jpeg", type=int, default=80)
    p.add_argument("--chrome", default=None, help="Ruta opcional a ejecutable Chrome/Chromium")
    args = p.parse_args()
    asyncio.run(main_async(args))


if __name__ == "__main__":
    main()
