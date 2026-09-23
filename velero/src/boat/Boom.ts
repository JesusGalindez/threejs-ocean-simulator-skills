/**
 * Boom — tapered tubular boom hinged at the mast gooseneck, running aft
 * above the cockpit, with end fittings and a mainsheet bail.
 */
import * as THREE from 'three';
import { type SailboatConfig } from '../config/boatParameters';
import { tag, tagMesh } from '../utils/geometry';
import type { BoatMaterials } from '../materials/boatMaterials';
import type { RigPoints } from './Mast';

/**
 * Station of the mainsheet bail (mid-boom sheeting), shared by the boom, the
 * mainsheet and the traveler so the sheet hangs vertically.
 */
export function mainsheetX(cfg: SailboatConfig, mastX: number): number {
  return mastX - cfg.boomLength + cfg.boomLength * 0.34;
}

export class Boom extends THREE.Group {
  constructor(cfg: SailboatConfig, mats: BoatMaterials, rig: RigPoints) {
    super();
    const { mastX, boomY, boomEndX } = rig;

    // The boom starts at the gooseneck on the aft face of the mast; it used to
    // run 0.15 m forward of the mast axis, i.e. through the spar.
    const fwdX = mastX - 0.1;
    const len = fwdX - boomEndX;
    const geo = new THREE.CylinderGeometry(0.05, 0.072, len, 16, 4);
    const boom = new THREE.Mesh(geo, mats.mast);
    boom.rotation.z = Math.PI / 2;
    boom.position.set((fwdX + boomEndX) / 2, boomY, 0);
    tagMesh(boom, 'boom', 'boat_boom_extrusion');
    this.add(boom);

    // Forward fitting
    const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, 0.16), mats.metalDark);
    jaw.position.set(fwdX - 0.06, boomY, 0);
    tagMesh(jaw, 'boom', 'boat_boom_jaw');
    this.add(jaw);

    // End cap + outhaul sheave
    const endCap = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.12, 14), mats.metalDark);
    endCap.rotation.z = Math.PI / 2;
    endCap.position.set(boomEndX, boomY, 0);
    tagMesh(endCap, 'boom', 'boat_boom_endcap');
    this.add(endCap);

    // Mainsheet bail (small eye under the boom, aft third)
    const bail = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.01, 8, 16), mats.metalPolished);
    bail.rotation.y = Math.PI / 2;
    // Same point the mainsheet in Rigging hangs from.
    bail.position.set(mainsheetX(cfg, mastX), boomY - 0.08, 0);
    this.add(bail);

    tag(this, 'boom', 'boat_boom');
  }
}
