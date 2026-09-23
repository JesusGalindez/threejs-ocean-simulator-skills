/**
 * Studio — owns renderer, scene, physical lighting + environment,
 * cameras, orbit controls, display modes (studio / technical /
 * wireframe / exploded), camera framing, animation and GLTF export.
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { Sailboat } from '../boat/Boat';
import { cameraPresets, frameObject, type CameraPresetName } from '../cameras/cameraPresets';

export type DisplayMode = 'studio' | 'technical' | 'wireframe';

interface CameraTween {
  camera: THREE.OrthographicCamera | THREE.PerspectiveCamera;
  fromPos: THREE.Vector3;
  toPos: THREE.Vector3;
  fromTarget: THREE.Vector3;
  toTarget: THREE.Vector3;
  t: number;
}

export class Studio {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private ortho: THREE.OrthographicCamera;
  private persp: THREE.PerspectiveCamera;
  private activeCamera!: THREE.OrthographicCamera | THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private boat: Sailboat;

  private mode: DisplayMode = 'studio';
  private technicalMat = new THREE.MeshStandardMaterial({ color: 0xb6b2a9, roughness: 0.72, metalness: 0.05 });
  private wireMat = new THREE.MeshBasicMaterial({ color: 0x3a3d40, wireframe: true });

  private explodeTarget = 0;
  private explodeCurrent = 0;
  private wind = false;
  private cameraTween: CameraTween | null = null;
  private clock = new THREE.Clock();
  private resizeObserver: ResizeObserver;
  private raf = 0;

  constructor(container: HTMLElement) {
    this.container = container;

    // Renderer
    this.renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(container.clientWidth, container.clientHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(this.renderer.domElement);

    // Warm neutral studio cyclorama (no horizon, no water).
    this.scene.background = new THREE.Color(0xe7e0d4);

    // Image-based lighting for premium PBR reflections.
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // Cameras
    const aspect = container.clientWidth / container.clientHeight;
    this.ortho = new THREE.OrthographicCamera(-10, 10, 10, -10, 0.1, 200);
    this.ortho.position.copy(cameraPresets.iso.position);
    this.persp = new THREE.PerspectiveCamera(32, aspect, 0.1, 300);
    this.persp.position.copy(cameraPresets.iso.position);
    this.activeCamera = this.ortho;

    // Controls
    this.controls = new OrbitControls(this.ortho, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.zoomSpeed = 0.85;
    this.controls.panSpeed = 0.7;
    this.controls.minZoom = 0.35;
    this.controls.maxZoom = 4;
    this.controls.autoRotateSpeed = 0.7;
    this.controls.target.set(0, 3, 0);

    this.buildLights();
    this.buildGround();

    // The asset
    this.boat = new Sailboat();
    this.scene.add(this.boat);
    // Contact-shadow floor just under the keel bulb (follows cfg.draft).
    const ground = this.scene.getObjectByName('studio_ground');
    if (ground) ground.position.y = new THREE.Box3().setFromObject(this.boat).min.y - 0.02;

    // Initial framing (never clips mast tip, bow, stern or keel).
    requestAnimationFrame(() => this.flyTo('iso', false));

    this.resizeObserver = new ResizeObserver(() => this.onResize());
    this.resizeObserver.observe(container);

    this.animate();
  }

  private buildLights() {
    const hemi = new THREE.HemisphereLight(0xfff7ec, 0xc9bda8, 0.7);
    this.scene.add(hemi);

    const key = new THREE.DirectionalLight(0xfff2df, 2.6);
    key.position.set(9, 17, 9);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.near = 1;
    key.shadow.camera.far = 55;
    const s = 14;
    key.shadow.camera.left = -s;
    key.shadow.camera.right = s;
    key.shadow.camera.top = s;
    key.shadow.camera.bottom = -s;
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 0.025;
    key.shadow.radius = 4;
    key.target.position.set(0, 2, 0);
    this.scene.add(key, key.target);

    const fill = new THREE.DirectionalLight(0xdfe9ff, 0.55);
    fill.position.set(-9, 7, -7);
    this.scene.add(fill);

    const rim = new THREE.DirectionalLight(0xffffff, 0.7);
    rim.position.set(-3, 9, -13);
    this.scene.add(rim);
  }

  private buildGround() {
    // Invisible studio floor receiving soft contact shadows.
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(90, 90),
      new THREE.ShadowMaterial({ color: 0x3a332a, opacity: 0.2 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    ground.name = 'studio_ground';
    this.scene.add(ground);
  }

  // ---------------------------------------------------------------- modes
  get currentMode(): DisplayMode {
    return this.mode;
  }

  setMode(mode: DisplayMode) {
    this.mode = mode;
    if (mode === 'technical') this.scene.overrideMaterial = this.technicalMat;
    else if (mode === 'wireframe') this.scene.overrideMaterial = this.wireMat;
    else this.scene.overrideMaterial = null;
  }

  setExploded(on: boolean) {
    this.explodeTarget = on ? 1 : 0;
    // Reframe to the *target* layout, then restore the current interpolated
    // state so the camera fit is correct when the animation finishes.
    const factor = this.explodeCurrent;
    this.boat.setExplode(this.explodeTarget);
    const aspect = this.container.clientWidth / this.container.clientHeight;
    frameObject(this.boat, this.activeCamera, aspect, 1.18);
    this.boat.setExplode(factor);
  }

  setWind(on: boolean) {
    this.wind = on;
  }

  setAutoRotate(on: boolean) {
    this.controls.autoRotate = on;
  }

  setComponentVisible(name: string, visible: boolean) {
    this.boat.setComponentVisible(name, visible);
  }

  /** Toggle interior parts that logically belong to the removed coachroof. */
  setOverheadInteriorVisible(visible: boolean) {
    const g = this.boat.getObjectByName('boat_interior_lighting');
    if (g) g.visible = visible;
  }

  // ------------------------------------------------------------- cameras
  flyTo(name: CameraPresetName, animate = true) {
    const preset = cameraPresets[name];
    const aspect = this.container.clientWidth / this.container.clientHeight;
    const incoming = preset.type === 'perspective' ? this.persp : this.ortho;
    const currentTarget = this.controls.target.clone();
    const currentPos = this.activeCamera.position.clone();
    const dir = preset.position.clone().sub(preset.target).normalize();

    // Put the incoming camera on the preset view axis BEFORE fitting,
    // so perspective framing measures extents along the correct direction.
    const center0 = new THREE.Box3().setFromObject(this.boat).getCenter(new THREE.Vector3());
    incoming.position.copy(center0).addScaledVector(dir, (incoming as THREE.PerspectiveCamera).isPerspectiveCamera ? 40 : 34);

    // Compute the final framed state from the asset bounds.
    const center = frameObject(this.boat, incoming, aspect);
    const finalTarget = center.clone();
    const finalPos: THREE.Vector3 = incoming.position.clone();
    if (!(incoming as THREE.PerspectiveCamera).isPerspectiveCamera) {
      // Ortho keeps a fixed comfortable distance; size comes from the frustum.
      finalPos.copy(center).addScaledVector(dir, 34);
      incoming.position.copy(finalPos);
      frameObject(this.boat, incoming, aspect);
    }

    if (!animate) {
      incoming.position.copy(finalPos);
      this.controls.object = incoming;
      this.activeCamera = incoming;
      this.controls.target.copy(finalTarget);
      this.controls.update();
      return;
    }

    this.controls.object = incoming;
    this.activeCamera = incoming;
    this.cameraTween = {
      camera: incoming,
      fromPos: currentPos,
      toPos: finalPos,
      fromTarget: currentTarget,
      toTarget: finalTarget,
      t: 0,
    };
  }

  resetCamera() {
    this.flyTo('iso');
  }

  // -------------------------------------------------------------- export
  private downloadBlob(blob: Blob, filename: string) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  exportModel(binary: boolean) {
    const exporter = new GLTFExporter();
    exporter.parse(
      this.boat,
      (result) => {
        if (binary) {
          this.downloadBlob(result as unknown as Blob, 'sailboat.glb');
        } else {
          const json = JSON.stringify(result, null, 2);
          this.downloadBlob(new Blob([json], { type: 'application/json' }), 'sailboat.gltf');
        }
      },
      (err) => console.error('GLTF export error', err),
      { binary, onlyVisible: false, trs: false, embedImages: true }
    );
  }

  // ---------------------------------------------------------------- loop
  private onResize() {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    this.renderer.setSize(w, h);
    const aspect = w / h;
    this.persp.aspect = aspect;
    this.persp.updateProjectionMatrix();
    frameObject(this.boat, this.activeCamera, aspect);
  }

  private easeInOut(t: number) {
    return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
  }

  private animate = () => {
    this.raf = requestAnimationFrame(this.animate);
    const dt = Math.min(this.clock.getDelta(), 0.05);
    const time = this.clock.elapsedTime;

    // Exploded view interpolation.
    if (Math.abs(this.explodeCurrent - this.explodeTarget) > 0.001) {
      this.explodeCurrent += (this.explodeTarget - this.explodeCurrent) * Math.min(1, dt * 5);
      this.boat.setExplode(this.explodeCurrent);
    }

    // Camera tweens.
    if (this.cameraTween) {
      const tw = this.cameraTween;
      tw.t = Math.min(1, tw.t + dt / 0.95);
      const e = this.easeInOut(tw.t);
      tw.camera.position.lerpVectors(tw.fromPos, tw.toPos, e);
      this.controls.target.lerpVectors(tw.fromTarget, tw.toTarget, e);
      if (tw.t >= 1) this.cameraTween = null;
    }

    // Prepared animation hooks.
    if (this.wind) {
      this.boat.updateWind(time, 1);
    }

    this.controls.update();
    this.renderer.render(this.scene, this.activeCamera);
  };

  dispose() {
    cancelAnimationFrame(this.raf);
    this.resizeObserver.disconnect();
    this.controls.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
