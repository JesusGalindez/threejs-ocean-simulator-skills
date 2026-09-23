/**
 * Rigging — standing rigging (forestay, split backstay, cap & lower
 * shrouds over two spreader levels) and the principal running rigging
 * (mainsheet purchase, jib sheets, boom vang). All cables are real
 * TubeGeometry along tensioned curves, never flat lines.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { DETAIL, type SailboatConfig } from '../config/boatParameters';
import { HullProfile } from './hullProfile';
import { makeTube, tag, tagMesh } from '../utils/geometry';
import type { BoatMaterials } from '../materials/boatMaterials';
import type { RigPoints } from './Mast';
import { mainsheetX } from './Boom';
import { cabinRoofY } from './Cabin';

export class Rigging extends THREE.Group {
  readonly profile: HullProfile;
  constructor(cfg: SailboatConfig, mats: BoatMaterials, rig: RigPoints, tack: THREE.Vector3) {
    super();
    this.profile = new HullProfile(cfg);
    const d = DETAIL[cfg.detailLevel];
    const p = this.profile;
    const segs = d.tubeSegments;
    const rad = d.cableRadial;

    const cable = (pts: THREE.Vector3[] | THREE.BufferGeometry, r: number, name: string, mat: THREE.Material = mats.rigging) => {
      const geo = Array.isArray(pts) ? makeTube(pts, r, segs * 2, rad) : pts;
      const mesh = tagMesh(new THREE.Mesh(geo, mat), 'rigging', name);
      mesh.castShadow = false;
      this.add(mesh);
      return mesh;
    };

    // ---- Forestay ----------------------------------------------------------------
    cable([tack.clone(), rig.forestayHead.clone()], 0.014, 'boat_forestay');

    // Wire under tension is straight between supports: one straight tube per
    // span, merged into a single mesh (the CatmullRom spline bowed the cap
    // shrouds out past the spreader tips).
    const wire = (pts: THREE.Vector3[], r: number) => {
      const spans: THREE.BufferGeometry[] = [];
      for (let i = 0; i < pts.length - 1; i++) spans.push(makeTube([pts[i], pts[i + 1]], r, segs, rad));
      return mergeGeometries(spans);
    };
    // ---- Split backstay -----------------------------------------------------------
    // One wire from the masthead down to a crane plate on the centerline, then
    // two legs to the transom corners. (Before: two wires left the masthead
    // already apart and bent in mid-air at the split, held by nothing.)
    const sternY = p.deckEdgeY(0.02) + 0.72;
    const sternX = p.x(0.02) - 0.1;
    // The split lies ON the masthead-transom line, so seen from the side the
    // backstay is one straight wire; only the legs spread athwartships.
    const split = rig.backstayHead.clone().lerp(new THREE.Vector3(sternX, sternY, 0), 0.72);
    cable([rig.backstayHead.clone(), split], 0.013, 'boat_backstay_upper');
    for (const side of [-1, 1] as const) {
      const tail = new THREE.Vector3(sternX, sternY, side * 0.85 * p.sz);
      cable([split, tail], 0.011, `boat_backstay_lower_${side < 0 ? 'port' : 'starboard'}`);
    }

    // ---- Shrouds (cap shrouds over spreaders + V1 lower shrouds) -----------------
    const deckY = p.deckEdgeY(cfg.mastStation);
    for (const side of [-1, 1] as const) {
      const sName = side < 0 ? 'port' : 'starboard';
      const [sp1, sp2] = rig.spreaders;
      const chain = new THREE.Vector3(rig.mastX - 0.85 * p.sx, deckY + 0.06, side * 1.5 * p.sz);
      const tip1 = new THREE.Vector3(sp1.x, sp1.y + 0.1, side * sp1.halfWidth);
      const tip2 = new THREE.Vector3(sp2.x, sp2.y + 0.1, side * sp2.halfWidth);
      cable(
        wire([chain, tip1, tip2, new THREE.Vector3(rig.mastX, rig.mastHeadY - 0.3, 0)], 0.015),
        0.015,
        `boat_${sName}_cap_shroud`
      );
      // Forward & aft lower shrouds (D1 pair)
      const fwd = new THREE.Vector3(rig.mastX + 0.85 * p.sx, deckY + 0.06, side * 1.42 * p.sz);
      const aft = new THREE.Vector3(rig.mastX - 1.35 * p.sx, deckY + 0.06, side * 1.42 * p.sz);
      cable([fwd, new THREE.Vector3(sp1.x, sp1.y - 0.55, 0)], 0.012, `boat_${sName}_forward_lower_shroud`);
      cable([aft, new THREE.Vector3(sp1.x, sp1.y - 0.9, 0)], 0.012, `boat_${sName}_aft_lower_shroud`);
    }

    // ---- Running rigging ----------------------------------------------------------
    // Mainsheet with a little sag, led to the traveler track at the aft cockpit
    // Mid-boom sheeting to the coachroof traveler right below the bail: the
    // traveler used to be on the transom, 2.7 m aft of the bail, so the sheet
    // pulled the boom aft instead of down.
    const bail = new THREE.Vector3(mainsheetX(cfg, rig.mastX), rig.boomY - 0.08, 0);
    const traveler = new THREE.Vector3(bail.x, cabinRoofY(p, p.tFromX(bail.x)) + 0.1, 0);
    const mid = bail.clone().lerp(traveler, 0.5);
    mid.y -= 0.18;
    cable([bail, mid, traveler], 0.012, 'boat_mainsheet', mats.rope);

    // Boom vang to the mast foot
    cable(
      [
        new THREE.Vector3(rig.mastX - 1.5 * cfg.boomLength / 5, rig.boomY - 0.05, 0),
        new THREE.Vector3(rig.mastX + 0.02, deckY + 0.32, 0.1),
      ],
      0.014,
      'boat_boom_vang',
      mats.metalDark
    );

    // Jib sheets to the cockpit primary winches
    const clew = rig.jibClew.clone();
    const winchT = 0.22;
    for (const side of [-1, 1] as const) {
      const winch = new THREE.Vector3(p.x(winchT), p.deckPoint(winchT, 0).y + 0.18, side * 1.02 * p.sz);
      const sag = clew.clone().lerp(winch, 0.5);
      sag.y -= 0.18;
      cable([clew, sag, winch], 0.009, `boat_jib_sheet_${side < 0 ? 'port' : 'starboard'}`, mats.rope);
    }

    // Lazy jack hint lines (two delicate V's at the boom)
    for (const fx of [-2.2, -3.2].map((f) => f * cfg.boomLength / 5)) {
      for (const side of [-1, 1] as const) {
        cable(
          [
            new THREE.Vector3(rig.mastX + 0.05, rig.boomY + 3.6, side * 0.08),
            new THREE.Vector3(rig.mastX + fx - 0.4, rig.boomY + 0.3, side * 0.5),
            new THREE.Vector3(rig.mastX + fx - 0.7, rig.boomY, side * 0.12),
          ],
          0.005,
          `boat_lazyjack_${fx}_${side < 0 ? 'port' : 'starboard'}`,
          mats.rope
        );
      }
    }

    tag(this, 'rigging', 'boat_rigging');
  }
}
