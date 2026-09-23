/**
 * Cockpit — aft cockpit well furniture: port/starboard benches with
 * cushions, a center table, and two independent
 * steering wheels on pedestals with instrument pods. Wheels expose a `spin` pivot
 * ready for updateSteering(angle).
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { type SailboatConfig } from '../config/boatParameters';
import { HullProfile } from './hullProfile';
import { COCKPIT } from './Deck';
import { cylinderBetween, tag, tagMesh } from '../utils/geometry';
import type { BoatMaterials } from '../materials/boatMaterials';

export class Cockpit extends THREE.Group {
  readonly profile: HullProfile;
  wheels: { port: THREE.Group; starboard: THREE.Group } = {
    port: new THREE.Group(),
    starboard: new THREE.Group(),
  };

  constructor(cfg: SailboatConfig, mats: BoatMaterials) {
    super();
    this.profile = new HullProfile(cfg);
    const p = this.profile;

    const bench = (
      x: number, z: number, w: number, d: number, deckY: number,
      cushion = true, name = 'boat_cockpit_seat'
    ) => {
      const g = new THREE.Group();
      const baseH = 0.3;
      const base = new THREE.Mesh(new RoundedBoxGeometry(d, baseH, w, 2, 0.03), mats.cabinWhite);
      base.position.set(x, deckY + baseH / 2, z);
      tagMesh(base, 'cockpit', name);
      g.add(base);
      if (cushion) {
        const cu = new THREE.Mesh(new RoundedBoxGeometry(d * 0.92, 0.07, w * 0.9, 2, 0.04), mats.cushion);
        cu.position.set(x, deckY + baseH + 0.035, z);
        tagMesh(cu, 'cockpit', name.replace('seat', 'cushion'));
        g.add(cu);
      }
      return g;
    };

    // Longitudinal benches (port / starboard), standing on the cockpit sole
    // against the well walls, forward of the wheels. (They were on the side
    // decks: seat 0.9 m above the cockpit floor and 0.4 m above the table.)
    const soleY = (t: number) => p.deckEdgeY(t) - COCKPIT.depth + 0.02;
    const bT0 = 0.115;
    const bT1 = COCKPIT.floorT1 - 0.005;
    const tMid = (bT0 + bT1) / 2;
    const xMid = p.x(tMid);
    const len = p.x(bT1) - p.x(bT0);
    const benchW = 0.4;
    const wellHalf = (t: number) => COCKPIT.floorQ * p.halfBeam(t) * 0.965;
    for (const side of [-1, 1] as const) {
      const z = side * (Math.min(wellHalf(bT0), wellHalf(bT1)) - benchW / 2 - 0.02);
      const b = bench(xMid, z, benchW, len, soleY(tMid), true, `boat_cockpit_seat_${side < 0 ? 'port' : 'starboard'}`);
      this.add(b);
    }
    // Aft bench
    {
      const t = 0.05;
      const w = p.halfBeam(t) * 1.15;
      this.add(bench(p.x(t), 0, w, 0.5, p.deckPoint(t, 0).y, true, 'boat_cockpit_seat_aft'));
    }

    // Center table (teak)
    {
      const t = 0.15;
      const x = p.x(t);
      const y = soleY(t);
      const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.5, 12), mats.metalPolished);
      ped.position.set(x, y + 0.28, 0);
      tagMesh(ped, 'cockpit', 'boat_cockpit_table_pedestal');
      const top = new THREE.Mesh(new RoundedBoxGeometry(0.85, 0.06, 0.5, 2, 0.03), mats.deckTeak);
      top.position.set(x, y + 0.55, 0);
      tagMesh(top, 'cockpit', 'boat_cockpit_table');
      this.add(ped, top);
    }

    // ---- Twin steering wheels ----------------------------------------------------
    // Twin wheels aft in the well, in front of the aft (helm) bench, turning
    // about a fore-and-aft axis. They stood on the side decks at the forward
    // end of the cockpit with the axle athwartships: seen from the helm, edge-on.
    const buildWheel = (side: -1 | 1) => {
      const t = 0.08;
      const x = p.x(t);
      const deckY = soleY(t);
      const z = side * 0.52 * p.sz;

      const pedestal = new THREE.Group();
      tag(pedestal, 'cockpit', `boat_${side < 0 ? 'port' : 'starboard'}_wheel_pedestal`);
      const post = cylinderBetween(
        new THREE.Vector3(x + 0.12, deckY, z),
        new THREE.Vector3(x + 0.08, deckY + 0.86, z),
        0.05, 12
      );
      post.material = mats.metalPolished; // cylinderBetween leaves three's default unlit white
      tagMesh(post, 'cockpit', 'boat_cockpit_wheel_post');
      pedestal.add(post);
      // Instrument pod on top of the pedestal (replaces the console that
      // blocked the companionway).
      const guard = new THREE.Mesh(new RoundedBoxGeometry(0.2, 0.2, 0.3, 2, 0.03), mats.metalDark);
      guard.position.set(x + 0.08, deckY + 0.96, z);
      tagMesh(guard, 'cockpit', 'boat_cockpit_wheel_guard');
      pedestal.add(guard);
      const panel = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.14, 0.24), mats.glass);
      panel.position.set(x - 0.03, deckY + 0.98, z);
      panel.rotation.z = -0.35;
      tagMesh(panel, 'cockpit', 'boat_cockpit_instrument_panel');
      pedestal.add(panel);

      // Axle along X (fore and aft), wheel face toward the helmsman aft,
      // top raked slightly forward.
      const gimbal = new THREE.Group();
      gimbal.position.set(x - 0.02, deckY + 0.86, z);
      gimbal.rotation.set(0, Math.PI / 2, 0);
      gimbal.rotateX(-0.12);
      const spin = new THREE.Group();
      tag(spin, 'cockpit', `boat_${side < 0 ? 'port' : 'starboard'}_wheel`);

      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.028, 12, 40), mats.metalPolished);
      tagMesh(rim, 'cockpit', 'boat_cockpit_wheel_rim');
      spin.add(rim);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.1, 16), mats.metalDark);
      hub.rotation.x = Math.PI / 2;
      tagMesh(hub, 'cockpit', 'boat_cockpit_wheel_hub');
      spin.add(hub);
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        const spoke = cylinderBetween(
          new THREE.Vector3(Math.cos(a) * 0.08, Math.sin(a) * 0.08, 0),
          new THREE.Vector3(Math.cos(a) * 0.39, Math.sin(a) * 0.39, 0),
          0.012, 8
        );
        spoke.material = mats.metalPolished; // cylinderBetween leaves three's default unlit white
        tagMesh(spoke, 'cockpit', 'boat_cockpit_wheel_spoke');
        spin.add(spoke);
      }
      // Turning knob
      const knob = new THREE.Mesh(new THREE.SphereGeometry(0.035, 12, 8), mats.rubber);
      knob.position.set(0.3, 0.28, 0.02);
      spin.add(knob);

      gimbal.add(spin);
      pedestal.add(gimbal);
      this.add(pedestal);
      if (side < 0) this.wheels.port = spin;
      else this.wheels.starboard = spin;
    };
    buildWheel(-1);
    buildWheel(1);

    tag(this, 'cockpit', 'boat_cockpit');
  }

  /** Future steering integration: spin both wheels in sync. */
  updateSteering(angle: number) {
    this.wheels.port.rotation.z = angle;
    this.wheels.starboard.rotation.z = angle;
  }
}
