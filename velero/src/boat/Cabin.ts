/**
 * Cabin — low, aerodynamic coachroof lofted from stations, with separate
 * glazing geometry (continuous side glass bands + mullions, a raked
 * windshield and an aft companionway), plus inset roof hatches.
 */
import * as THREE from 'three';
import { DETAIL, type SailboatConfig } from '../config/boatParameters';
import { HullProfile } from './hullProfile';
import { loftSections, makeRibbon, tag, tagMesh } from '../utils/geometry';
import type { BoatMaterials } from '../materials/boatMaterials';

const T0 = 0.2;
const T1 = 0.5;

const norm = (t: number) => Math.min(1, Math.max(0, (t - T0) / (T1 - T0)));
const trunkBaseY = (p: HullProfile, t: number) => p.deckPoint(t, 0).y - 0.03;
const trunkHeight = (t: number) => 0.5 + 0.2 * Math.pow(Math.sin(Math.PI * norm(t)), 0.85);

/** Half width of the coachroof at station t (grows with the beam). */
export function cabinHalfW(p: HullProfile, t: number): number {
  return (0.3 + 0.56 * Math.pow(Math.sin(Math.PI * norm(t)), 0.62)) * p.sz;
}
const CORNER_R = 0.15;

/** Height of the coachroof crown on the centerline at station t. */
export function cabinRoofY(p: HullProfile, t: number): number {
  return cabinRoofYAt(p, t, 0);
}

/** Height of the (crowned) coachroof at station t and athwartships offset z. */
export function cabinRoofYAt(p: HullProfile, t: number, z: number): number {
  const roofHalf = Math.max(0.05, cabinHalfW(p, t) - CORNER_R);
  const q = Math.min(1, Math.abs(z) / roofHalf);
  return trunkBaseY(p, t) + trunkHeight(t) - 0.02 + 0.05 * (1 - q * q);
}

export class Cabin extends THREE.Group {
  readonly profile: HullProfile;
  constructor(cfg: SailboatConfig, mats: BoatMaterials) {
    super();
    this.profile = new HullProfile(cfg);
    const p = this.profile;
    const d = DETAIL[cfg.detailLevel];

    const halfW = (t: number) => cabinHalfW(p, t);
    const baseY = (t: number) => trunkBaseY(p, t);
    const height = trunkHeight;

    // ---- Trunk shell ------------------------------------------------------------
    const stations: THREE.Vector3[][] = [];
    const N = Math.max(16, Math.round(d.stations * 0.55));
    for (let i = 0; i < N; i++) {
      const t = T0 + (T1 - T0) * (i / (N - 1));
      const hw = halfW(t);
      const y0 = baseY(t);
      const h = height(t);
      const pts: THREE.Vector3[] = [];
      const add = (z: number, y: number) => pts.push(new THREE.Vector3(p.x(t), y0 + y, z));

      add(-hw, -0.04);
      add(-hw * 0.995, 0.4);
      // port upper corner radius
      const r = CORNER_R;
      for (let k = 1; k <= 3; k++) {
        const a = Math.PI - (Math.PI / 2) * (k / 3);
        add(-hw + r + r * Math.cos(a), 0.4 + r * Math.sin(a));
      }
      // crowned roof
      const roofHalf = hw - r;
      for (let k = 1; k <= 6; k++) {
        const q = -1 + (2 * k) / 6;
        add(q * roofHalf, h - 0.02 + 0.05 * (1 - q * q));
      }
      // starboard corner
      for (let k = 1; k <= 3; k++) {
        const a = Math.PI / 2 - (Math.PI / 2) * (k / 3);
        add(hw - r + r * Math.cos(a), 0.4 + r * Math.sin(a));
      }
      add(hw * 0.995, 0.4);
      add(hw, -0.04);
      // hidden bottom closure
      for (let k = 1; k <= 3; k++) {
        const q = 1 - (2 * k) / 3;
        add(q * hw, -0.06);
      }
      stations.push(pts);
    }
    const trunk = tagMesh(new THREE.Mesh(loftSections(stations), mats.cabinWhite), 'cabin', 'boat_cabin_trunk');
    this.add(trunk);

    // ---- Side glazing ribbons ---------------------------------------------------
    const sideGlass = (side: 1 | -1, name: string) => {
      const top: THREE.Vector3[] = [];
      const bot: THREE.Vector3[] = [];
      const n = 18;
      for (let i = 0; i <= n; i++) {
        const t = 0.24 + (0.46 - 0.24) * (i / n);
        const hw = halfW(t);
        const y0 = baseY(t);
        const z = side * (hw * 0.995 + 0.015);
        const x = p.x(t);
        top.push(new THREE.Vector3(x, y0 + 0.42, z));
        bot.push(new THREE.Vector3(x, y0 + 0.16, z));
      }
      const mesh = tagMesh(new THREE.Mesh(makeRibbon(top, bot, side < 0), mats.glass), 'cabin', name);
      mesh.castShadow = false;
      return mesh;
    };
    this.add(sideGlass(-1, 'boat_cabin_window_port'));
    this.add(sideGlass(1, 'boat_cabin_window_starboard'));

    // Mullions
    for (const t of [0.3, 0.38, 0.46]) {
      for (const side of [-1, 1] as const) {
        const hw = halfW(t);
        const y0 = baseY(t);
        const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.3, 0.03), mats.cabinWhite);
        mullion.position.set(p.x(t), y0 + 0.29, side * (hw * 0.995 + 0.02));
        tagMesh(mullion, 'cabin', 'boat_cabin_mullion');
        this.add(mullion);
      }
    }

    // ---- Windshield (raked front band) ------------------------------------------
    {
      const top: THREE.Vector3[] = [];
      const bot: THREE.Vector3[] = [];
      const t = 0.5;
      for (let i = 0; i <= 10; i++) {
        const q = -0.72 + (1.44 * i) / 10;
        const z = q * halfW(t);
        const y0 = baseY(t);
        // Raked forward from the trunk's front face.
        top.push(new THREE.Vector3(p.x(t) + 0.05, y0 + 0.47 - 0.02 * Math.abs(q), z * 0.95));
        bot.push(new THREE.Vector3(p.x(t) + 0.13, y0 + 0.17 - 0.05 * Math.abs(q), z * 0.8));
      }
      const ws = tagMesh(new THREE.Mesh(makeRibbon(top, bot, false), mats.glass), 'cabin', 'boat_cabin_windshield');
      ws.castShadow = false;
      this.add(ws);
    }

    // ---- Aft companionway --------------------------------------------------------
    {
      const t = 0.205;
      const top: THREE.Vector3[] = [];
      const bot: THREE.Vector3[] = [];
      for (let i = 0; i <= 8; i++) {
        const q = -0.55 + (1.1 * i) / 8;
        const y0 = baseY(T0);
        const z = q * halfW(T0) * 0.9;
        top.push(new THREE.Vector3(p.x(t) - 0.03, y0 + 0.46, z));
        bot.push(new THREE.Vector3(p.x(t) - 0.05, y0 + 0.02, z));
      }
      const comp = tagMesh(new THREE.Mesh(makeRibbon(top, bot, true), mats.rubber), 'cabin', 'boat_cabin_companionway');
      comp.castShadow = false;
      this.add(comp);
    }

    // ---- Roof hatches -------------------------------------------------------------
    const addHatch = (t: number, w: number, depth: number) => {
      const y0 = baseY(t) + height(t) + 0.045;
      const frame = new THREE.Mesh(new THREE.BoxGeometry(depth + 0.08, 0.02, w + 0.08), mats.metalPolished);
      frame.position.set(p.x(t), y0, 0);
      tagMesh(frame, 'cabin', 'boat_cabin_hatch_frame');
      const glass = new THREE.Mesh(new THREE.BoxGeometry(depth, 0.024, w), mats.glass);
      glass.position.set(p.x(t), y0 + 0.005, 0);
      tagMesh(glass, 'cabin', 'boat_cabin_hatch');
      glass.castShadow = false;
      this.add(frame, glass);
    };
    addHatch(0.31, 0.5 * p.sz, 0.6);
    addHatch(0.4, 0.5 * p.sz, 0.6);

    tag(this, 'cabin', 'boat_cabin');
  }
}
