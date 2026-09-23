/**
 * Hull — fully procedural hydrodynamic hull.
 *
 * Cross sections are lofted from `HullProfile` (stations from transom to
 * raked stem). No boxes: the shell is one continuous indexed BufferGeometry
 * with a closed transom cap, a fine bow, soft bilges and a cambered deck crown
 * baked into every section.
 */
import * as THREE from 'three';
import { DETAIL, type SailboatConfig } from '../config/boatParameters';
import { HullProfile } from './hullProfile';
import { loftSections, makeRibbon, makeTube, tag, tagMesh } from '../utils/geometry';
import type { BoatMaterials } from '../materials/boatMaterials';

export class Hull extends THREE.Group {
  readonly profile: HullProfile;
  constructor(cfg: SailboatConfig, mats: BoatMaterials) {
    super();
    this.profile = new HullProfile(cfg);
    const d = DETAIL[cfg.detailLevel];

    // ---- Shell: lofted stations ------------------------------------------------
    const stations: THREE.Vector3[][] = [];
    const N = d.stations;
    for (let i = 0; i < N; i++) {
      const t = i / (N - 1);
      // Slightly denser sampling toward the bow.
      const tt = Math.pow(t, 1.04);
      stations.push(this.profile.section(tt, d.sidePts));
    }
    const shellGeo = loftSections(stations, { capStart: true, capEnd: true, closed: false });
    const shell = tagMesh(new THREE.Mesh(shellGeo, mats.hull), 'hull', 'boat_hull_shell');
    this.add(shell);

    // ---- Boot stripe (dark ribbon following the body) --------------------------
    const stripeTop: THREE.Vector3[] = [];
    const stripeBottom: THREE.Vector3[] = [];
    const stripeTopS: THREE.Vector3[] = [];
    const stripeBottomS: THREE.Vector3[] = [];
    for (let i = 0; i < N; i++) {
      const t = Math.pow(i / (N - 1), 1.04);
      if (t < 0.03 || t > 0.985) continue;
      // Exact point of the shell at the stripe height (snapping to the nearest
      // section vertex made the stripe zigzag between stations).
      const p = this.profile;
      // Boot top just above the design waterline (y = 0).
      const targetY = 0.08;
      const hf = (targetY - p.bottomY(t)) / Math.max(0.001, p.deckEdgeY(t) - p.bottomY(t));
      const x = p.x(t) + p.rakeX(t, hf);
      const w = p.halfWidthAt(t, targetY);
      if (w < 0.05) continue;
      const pp = new THREE.Vector3(x, targetY, -w);
      const ps = new THREE.Vector3(x, targetY, w);
      stripeTop.push(pp.clone().add(new THREE.Vector3(0, 0.028, -0.018)));
      stripeBottom.push(pp.clone().add(new THREE.Vector3(0, -0.028, -0.018)));
      stripeTopS.push(ps.clone().add(new THREE.Vector3(0, 0.028, 0.018)));
      stripeBottomS.push(ps.clone().add(new THREE.Vector3(0, -0.028, 0.018)));
    }
    const stripeP = tagMesh(
      new THREE.Mesh(makeRibbon(stripeTop, stripeBottom), mats.stripe), 'hull', 'boat_hull_bootstripe_port');
    const stripeS = tagMesh(
      new THREE.Mesh(makeRibbon(stripeTopS, stripeBottomS, true), mats.stripe), 'hull', 'boat_hull_bootstripe_starboard');
    stripeP.material = mats.stripe; stripeS.material = mats.stripe;
    this.add(stripeP, stripeS);

    // ---- Rub rail along the sheer ----------------------------------------------
    const railPtsP: THREE.Vector3[] = [];
    const railPtsS: THREE.Vector3[] = [];
    for (let i = 1; i < N - 1; i++) {
      const t = Math.pow(i / (N - 1), 1.04);
      const edge = this.profile.deckEdgeY(t);
      const b = this.profile.halfBeam(t);
      railPtsP.push(new THREE.Vector3(this.profile.x(t) + this.profile.rakeX(t, 1) * 0.92, edge + 0.02, -b - 0.015));
      railPtsS.push(new THREE.Vector3(this.profile.x(t) + this.profile.rakeX(t, 1) * 0.92, edge + 0.02, b + 0.015));
    }
    this.add(
      tagMesh(new THREE.Mesh(makeTube(railPtsP, 0.022, 40, 6), mats.rubber), 'hull', 'boat_hull_rubrail_port'),
      tagMesh(new THREE.Mesh(makeTube(railPtsS, 0.022, 40, 6), mats.rubber), 'hull', 'boat_hull_rubrail_starboard'),
    );

    tag(this, 'hull', 'boat_hull');
  }
}
