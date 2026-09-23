/**
 * Keel — swept fin keel built from lofted symmetric NACA-style foil
 * sections with a root fillet and a cast torpedo bulb. Everything is
 * centered exactly on z = 0 and aligned below the mast (lead of CE).
 */
import * as THREE from 'three';
import { type SailboatConfig } from '../config/boatParameters';
import { foilSection, loftSections, tag, tagMesh } from '../utils/geometry';
import { HullProfile } from './hullProfile';
import type { BoatMaterials } from '../materials/boatMaterials';

export class Keel extends THREE.Group {
  constructor(cfg: SailboatConfig, mats: BoatMaterials) {
    super();

    const p = new HullProfile(cfg);
    const sx = p.sx;         // fin and bulb grow with the boat's length
    const cxRoot = 0.06 * sx; // fin root center, just aft of the mast step
    // Fin from inside the canoe body down to the bulb, whose underside is at
    // -draft (y = 0 is the waterline).
    const bulbHalfH = 0.17;
    const bulbY = -cfg.draft + bulbHalfH;
    const rootY = p.bottomY(p.tFromX(cxRoot)) + 0.16;
    const tipY = Math.min(bulbY + 0.16, rootY - 0.3);
    const N = 12;
    const stations: THREE.Vector3[][] = [];
    for (let i = 0; i < N; i++) {
      const r = i / (N - 1);
      const chord = (2.05 * (1 - r) + 1.02 * r) * sx;
      const thick = (0.12 * (1 - r) + 0.045 * r) * sx;
      const loop = foilSection(chord, thick, cfg.detailLevel >= 2 ? 14 : 9);
      const y = rootY + (tipY - rootY) * r;
      const cx = cxRoot - 0.26 * r * sx;
      for (const pt of loop) {
        pt.y = y;
        pt.x += cx;
        // Root fairing fillet flaring into the hull.
        if (i < 2) pt.z *= 1 + (2 - i) * 0.32;
      }
      // Sections loft downward: reverse the loop so outward normals face out.
      loop.reverse();
      stations.push(loop);
    }
    const fin = tagMesh(new THREE.Mesh(loftSections(stations), mats.underwater), 'keel', 'boat_keel_fin');
    this.add(fin);

    // Torpedo bulb (ellipsoid, perfectly centered).
    const bulbCx = cxRoot - 0.2 * sx;
    const bulb = tagMesh(new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), mats.underwater), 'keel', 'boat_keel_bulb');
    bulb.scale.set(0.74 * sx, bulbHalfH, 0.24 * sx);
    bulb.position.set(bulbCx, bulbY, 0);
    this.add(bulb);

    // Fairing tips at both bulb ends.
    const nose = tagMesh(new THREE.Mesh(new THREE.SphereGeometry(1, 18, 10), mats.underwater), 'keel', 'boat_keel_bulb_nose');
    nose.scale.set(0.2 * sx, 0.165, 0.22 * sx);
    nose.position.set(bulbCx + 0.62 * sx, bulbY, 0);
    const tail = tagMesh(new THREE.Mesh(new THREE.SphereGeometry(1, 18, 10), mats.underwater), 'keel', 'boat_keel_bulb_tail');
    tail.scale.set(0.26 * sx, 0.15, 0.2 * sx);
    tail.position.set(bulbCx - 0.6 * sx, bulbY, 0);
    this.add(nose, tail);

    tag(this, 'keel', 'boat_keel');
  }
}
