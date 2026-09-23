/**
 * Rudder — spade rudder hung directly under the transom on the centerline
 * (z = 0), built from tapered symmetric NACA foil sections, with the stock
 * rising through the transom into the cockpit steering gear.
 */
import * as THREE from 'three';
import { type SailboatConfig } from '../config/boatParameters';
import { HullProfile } from './hullProfile';
import { cylinderBetween, foilSection, loftSections, tag, tagMesh } from '../utils/geometry';
import type { BoatMaterials } from '../materials/boatMaterials';

export class Rudder extends THREE.Group {
  readonly profile: HullProfile;
  constructor(cfg: SailboatConfig, mats: BoatMaterials) {
    super();
    this.profile = new HullProfile(cfg);

    // Centerline axis just forward of the transom, so the blade trails under it.
    const sx = this.profile.sx; // blade grows with the boat's length
    const cx = this.profile.x(0.02) + 0.12 * sx;
    // Root inside the hull above the blade; tip at 3/4 of the draft below the
    // waterline (shallower than the keel, so it grounds second).
    const topY = this.profile.bottomY(this.profile.tFromX(cx)) + 0.1;
    const botY = Math.min(-0.75 * cfg.draft, topY - 0.5);
    const N = 9;
    const stations: THREE.Vector3[][] = [];
    for (let i = 0; i < N; i++) {
      const r = i / (N - 1);
      const chord = (0.82 * (1 - r) + 0.42 * r) * sx;
      const thick = (0.085 * (1 - r) + 0.03 * r) * sx;
      const loop = foilSection(chord, thick, cfg.detailLevel >= 2 ? 12 : 8);
      const y = topY + (botY - topY) * r;
      for (const pt of loop) {
        pt.y = y;
        pt.x += cx - 0.1 * r * sx;
      }
      loop.reverse(); // lofted downward: keep outward-facing normals
      stations.push(loop);
    }
    const blade = tagMesh(new THREE.Mesh(loftSections(stations), mats.underwater), 'rudder', 'boat_rudder_blade');
    this.add(blade);

    // Stock through the transom into the cockpit (centerline).
    const stock = cylinderBetween(
      new THREE.Vector3(cx, topY, 0),
      new THREE.Vector3(cx, this.profile.deckEdgeY(0.02) - 0.12, 0),
      0.045, 12
    );
    stock.material = mats.metalPolished; // cylinderBetween leaves three's default unlit white
    tagMesh(stock, 'rudder', 'boat_rudder_stock');
    this.add(stock);

    // Steering quadrant head (small horizontal disk) at the stock top.
    const quadrant = tagMesh(
      new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.05, 16), mats.metalDark),
      'rudder', 'boat_rudder_quadrant'
    );
    quadrant.position.set(cx, this.profile.deckEdgeY(0.02) - 0.2, 0);
    this.add(quadrant);

    tag(this, 'rudder', 'boat_rudder');
  }
}
