import { useEffect, useRef, useState } from 'react';
import {
  Anchor, Box, Camera, Download, Eye, EyeOff, GitBranch, Layers,
  Move3d, Orbit, RefreshCcw, Ship, Wind,
} from 'lucide-react';
import { Studio, type DisplayMode } from './studio/Studio';
import type { CameraPresetName } from './cameras/cameraPresets';
import { boatConfig } from './config/boatParameters';

const COMPONENTS: Array<{ id: string; label: string }> = [
  { id: 'hull', label: 'Casco' },
  { id: 'deck', label: 'Cubierta' },
  { id: 'cabin', label: 'Cabina' },
  { id: 'interior', label: 'Interior habitable' },
  { id: 'cockpit', label: 'Cockpit' },
  { id: 'mast', label: 'Mástil' },
  { id: 'boom', label: 'Botavara' },
  { id: 'rigging', label: 'Jarcia' },
  { id: 'mainSail', label: 'Vela mayor' },
  { id: 'jib', label: 'Foque / Génova' },
  { id: 'keel', label: 'Quilla' },
  { id: 'rudder', label: 'Timón' },
  { id: 'details', label: 'Equipos de cubierta' },
];

const CUTAWAY_IDS = ['deck', 'cabin', 'cockpit', 'details'];

const CAMERAS: Array<{ id: CameraPresetName; label: string }> = [
  { id: 'iso', label: 'ISO' },
  { id: 'front', label: 'Frente' },
  { id: 'side', label: 'Perfil' },
  { id: 'top', label: 'Planta' },
  { id: 'rear', label: 'Popa' },
  { id: 'perspective', label: 'Perspectiva' },
];

const MODES: Array<{ id: DisplayMode; label: string }> = [
  { id: 'studio', label: 'Estudio' },
  { id: 'technical', label: 'Técnico' },
  { id: 'wireframe', label: 'Alambre' },
];

function Section({ icon, title, children }: { icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return (
    <div className="border-b border-white/10 px-4 py-4">
      <div className="mb-3 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-stone-400">
        {icon}
        <span>{title}</span>
      </div>
      {children}
    </div>
  );
}

export default function App() {
  const mountRef = useRef<HTMLDivElement>(null);
  const studioRef = useRef<Studio | null>(null);

  const [mode, setMode] = useState<DisplayMode>('studio');
  const [camera, setCamera] = useState<CameraPresetName>('iso');
  const [exploded, setExploded] = useState(false);
  const [wind, setWind] = useState(false);
  const [autoRotate, setAutoRotate] = useState(false);
  const [visible, setVisible] = useState<Record<string, boolean>>(
    Object.fromEntries(COMPONENTS.map((c) => [c.id, true]))
  );
  const [panelOpen, setPanelOpen] = useState(true);
  const [cutaway, setCutaway] = useState(false);

  useEffect(() => {
    if (!mountRef.current) return;
    const studio = new Studio(mountRef.current);
    studioRef.current = studio;
    return () => {
      studio.dispose();
      studioRef.current = null;
    };
  }, []);

  const changeMode = (m: DisplayMode) => {
    setMode(m);
    studioRef.current?.setMode(m);
  };
  const changeCamera = (c: CameraPresetName) => {
    setCamera(c);
    studioRef.current?.flyTo(c);
  };
  const toggleComponent = (id: string) => {
    setVisible((prev) => {
      const next = { ...prev, [id]: !prev[id] };
      studioRef.current?.setComponentVisible(id, next[id]);
      return next;
    });
  };

  const toggleCutaway = () => {
    const nextState = !cutaway;
    setCutaway(nextState);
    setVisible((prev) => {
      const cp: Record<string, boolean> = { ...prev, interior: true };
      CUTAWAY_IDS.forEach((id) => { cp[id] = !nextState; });
      return cp;
    });
    CUTAWAY_IDS.forEach((id) => studioRef.current?.setComponentVisible(id, !nextState));
    studioRef.current?.setComponentVisible('interior', true);
    studioRef.current?.setOverheadInteriorVisible(!nextState);
    if (nextState) studioRef.current?.flyTo('iso');
  };

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#e7e0d4] font-sans text-stone-800">
      {/* 3D viewport */}
      <div ref={mountRef} className="absolute inset-0" />

      {/* Header */}
      <div className="pointer-events-none absolute left-0 right-0 top-0 flex items-start justify-between p-5">
        <div className="pointer-events-auto rounded-2xl border border-white/10 bg-stone-900/85 px-5 py-3.5 text-white shadow-2xl backdrop-blur-md">
          <div className="flex items-center gap-2.5">
            <Ship className="h-5 w-5 text-amber-300" strokeWidth={1.8} />
            <h1 className="text-[15px] font-semibold tracking-wide">Velero Paramétrico Semántico 3D</h1>
          </div>
          <p className="mt-1 pl-8 text-[11px] leading-relaxed text-stone-400">
            Three.js · BufferGeometry procedural · PBR · {boatConfig.length.toFixed(0)} m de eslora · mástil {boatConfig.mastHeight.toFixed(0)} m
          </p>
        </div>

        <div className="pointer-events-auto flex gap-2">
          <button
            onClick={() => setPanelOpen((v) => !v)}
            className="flex items-center gap-2 rounded-xl border border-white/10 bg-stone-900/85 px-3.5 py-2.5 text-xs font-medium text-white shadow-xl backdrop-blur-md transition hover:bg-stone-800"
          >
            <Layers className="h-4 w-4 text-amber-300" />
            {panelOpen ? 'Ocultar panel' : 'Mostrar panel'}
          </button>
        </div>
      </div>

      {/* Control panel */}
      {panelOpen && (
        <div className="absolute right-5 top-24 bottom-5 flex w-[300px] flex-col overflow-hidden rounded-2xl border border-white/10 bg-stone-900/90 text-white shadow-2xl backdrop-blur-md">
          <div className="flex-1 overflow-y-auto [scrollbar-width:thin]">
            <Section icon={<Camera className="h-3.5 w-3.5" />} title="Cámaras">
              <div className="grid grid-cols-3 gap-1.5">
                {CAMERAS.map((c) => (
                  <button
                    key={c.id}
                    onClick={() => changeCamera(c.id)}
                    className={`rounded-lg px-2 py-2 text-[11px] font-medium transition ${
                      camera === c.id
                        ? 'bg-amber-400 text-stone-900'
                        : 'bg-white/5 text-stone-300 hover:bg-white/10'
                    }`}
                  >
                    {c.label}
                  </button>
                ))}
              </div>
              <button
                onClick={() => studioRef.current?.resetCamera()}
                className="mt-2 flex w-full items-center justify-center gap-2 rounded-lg bg-white/5 px-2 py-2 text-[11px] font-medium text-stone-300 transition hover:bg-white/10"
              >
                <RefreshCcw className="h-3.5 w-3.5" /> Restablecer cámara
              </button>
            </Section>

            <Section icon={<Box className="h-3.5 w-3.5" />} title="Modos de visualización">
              <div className="grid grid-cols-3 gap-1.5">
                {MODES.map((m) => (
                  <button
                    key={m.id}
                    onClick={() => changeMode(m.id)}
                    className={`rounded-lg px-2 py-2 text-[11px] font-medium transition ${
                      mode === m.id
                        ? 'bg-amber-400 text-stone-900'
                        : 'bg-white/5 text-stone-300 hover:bg-white/10'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
              <div className="mt-2 space-y-1.5">
                <Toggle
                  active={exploded}
                  onClick={() => { setExploded(v => !v); studioRef.current?.setExploded(!exploded); }}
                  icon={<GitBranch className="h-3.5 w-3.5" />}
                  label="Vista explotada"
                />
                <Toggle
                  active={wind}
                  onClick={() => { setWind(v => !v); studioRef.current?.setWind(!wind); }}
                  icon={<Wind className="h-3.5 w-3.5" />}
                  label="Animación de viento"
                />
                <Toggle
                  active={autoRotate}
                  onClick={() => { setAutoRotate(v => !v); studioRef.current?.setAutoRotate(!autoRotate); }}
                  icon={<Orbit className="h-3.5 w-3.5" />}
                  label="Órbita automática"
                />
              </div>
            </Section>

            <Section icon={<Move3d className="h-3.5 w-3.5" />} title="Componentes">
              <button
                onClick={toggleCutaway}
                className={`mb-2.5 flex w-full items-center justify-center gap-2 rounded-lg px-2 py-2 text-[11.5px] font-semibold transition ${
                  cutaway ? 'bg-amber-400 text-stone-900' : 'bg-white/5 text-stone-200 hover:bg-white/10'
                }`}
              >
                <Box className="h-3.5 w-3.5" />
                {cutaway ? 'Restaurar cubierta' : 'Ver interior (corte)'}
              </button>
              <div className="grid grid-cols-1 gap-1">
                {COMPONENTS.map((c) => (
                  <button
                    key={c.id}
                    onClick={() => toggleComponent(c.id)}
                    className={`flex items-center justify-between rounded-lg px-2.5 py-1.5 text-[11.5px] transition ${
                      visible[c.id] ? 'bg-white/5 text-stone-200 hover:bg-white/10' : 'bg-transparent text-stone-500 hover:bg-white/5'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      {visible[c.id]
                        ? <Eye className="h-3.5 w-3.5 text-amber-300" />
                        : <EyeOff className="h-3.5 w-3.5" />}
                      {c.label}
                    </span>
                    <span className={`h-1.5 w-1.5 rounded-full ${visible[c.id] ? 'bg-emerald-400' : 'bg-stone-600'}`} />
                  </button>
                ))}
              </div>
            </Section>

            <Section icon={<Download className="h-3.5 w-3.5" />} title="Exportación (IA / GLTF)">
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  onClick={() => studioRef.current?.exportModel(true)}
                  className="rounded-lg bg-amber-400 px-2 py-2 text-[11px] font-semibold text-stone-900 transition hover:bg-amber-300"
                >
                  Exportar .glb
                </button>
                <button
                  onClick={() => studioRef.current?.exportModel(false)}
                  className="rounded-lg bg-white/10 px-2 py-2 text-[11px] font-semibold text-white transition hover:bg-white/20"
                >
                  Exportar .gltf
                </button>
              </div>
              <p className="mt-2 text-[10px] leading-relaxed text-stone-500">
                La jerarquía exportada conserva los nombres semánticos boat_hull, boat_mast, boat_main_sail…
              </p>
            </Section>
          </div>
        </div>
      )}

      {/* Footer hint */}
      <div className="pointer-events-none absolute bottom-5 left-5 flex items-center gap-3 rounded-xl border border-white/10 bg-stone-900/80 px-4 py-2.5 text-[10.5px] text-stone-300 shadow-xl backdrop-blur-md">
        <Anchor className="h-3.5 w-3.5 text-amber-300" />
        <span><b className="text-stone-100">Arrastrar</b> orbitar</span>
        <span className="text-stone-600">|</span>
        <span><b className="text-stone-100">Rueda</b> zoom</span>
        <span className="text-stone-600">|</span>
        <span><b className="text-stone-100">Clic derecho</b> pane</span>
      </div>
    </div>
  );
}

function Toggle({ active, onClick, icon, label }: {
  active: boolean; onClick: () => void; icon: React.ReactNode; label: string;
}) {
  return (
    <button
      onClick={onClick}
      className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-[11.5px] font-medium transition ${
        active ? 'bg-amber-400/15 text-amber-200 ring-1 ring-amber-400/40' : 'bg-white/5 text-stone-300 hover:bg-white/10'
      }`}
    >
      <span className="flex items-center gap-2">{icon}{label}</span>
      <span className={`relative h-4 w-7 rounded-full transition ${active ? 'bg-amber-400' : 'bg-stone-600'}`}>
        <span className={`absolute top-0.5 h-3 w-3 rounded-full bg-white transition-all ${active ? 'left-3.5' : 'left-0.5'}`} />
      </span>
    </button>
  );
}
