/**
 * Mast — tapered satin-graphite spar with mast boot, two swept spreader
 * sets, masthead crane / instruments and navigation light. Key attachment
 * points are written into the shared `rig` descriptor for rigging & sails.
 */
import * as THREE from 'three';
import { REF_BEAM, type SailboatConfig } from '../config/boatParameters';
import { cylinderBetween, tag, tagMesh } from '../utils/geometry';
import type { BoatMaterials } from '../materials/boatMaterials';

export interface SpreaderSet {
  y: number;
  halfWidth: number;
  x: number;
}

export interface RigPoints {
  mastX: number;
  mastBaseY: number;
  mastHeadY: number;
  boomY: number;
  boomEndX: number;
  forestayHead: THREE.Vector3;
  backstayHead: THREE.Vector3;
  spreaders: SpreaderSet[];
  /** Genoa clew, sheeted to leeward (+Z, the side the sails fill to). */
  jibClew: THREE.Vector3;
}

export class Mast extends THREE.Group {
  constructor(cfg: SailboatConfig, mats: BoatMaterials, rig: RigPoints) {
    super();
    const { mastX: mx, mastBaseY, mastHeadY } = rig;

    // Tapered extrusion
    const mastGeo = new THREE.CylinderGeometry(0.045, 0.085, mastHeadY - mastBaseY + 0.4, 18, 8);
    const mast = new THREE.Mesh(mastGeo, mats.mast);
    mast.position.set(mx, (mastHeadY + mastBaseY) / 2 + 0.1, 0);
    tagMesh(mast, 'mast', 'boat_mast_extrusion');
    this.add(mast);

    // Mast boot / collar at deck
    const boot = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.2, 0.34, 20), mats.metalDark);
    boot.position.set(mx, mastBaseY + 0.08, 0);
    tagMesh(boot, 'mast', 'boat_mast_boot');
    this.add(boot);

    // Spreaders (two sets, slightly swept aft and upswept)
    const levels: Array<[number, number]> = [
      // Spreader spans follow the beam (the cap shrouds land at the hull edge).
      [mastBaseY + cfg.mastHeight * 0.46, 1.72 * cfg.beam / REF_BEAM],
      [mastBaseY + cfg.mastHeight * 0.68, 1.24 * cfg.beam / REF_BEAM],
    ];
    rig.spreaders = [];
    levels.forEach(([y, half], i) => {
      const x = mx - 0.06 - i * 0.04;
      for (const side of [-1, 1] as const) {
        const root = new THREE.Vector3(x, y, 0);
        const tip = new THREE.Vector3(x - 0.32, y + 0.1, side * half);
        const strut = cylinderBetween(root, tip, 0.032, 10, 0.022);
        strut.material = mats.mast; // cylinderBetween leaves three's default unlit white
        tagMesh(strut, 'mast', `boat_mast_spreader_${i + 1}_${side < 0 ? 'port' : 'starboard'}`);
        this.add(strut);
        const endCap = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), mats.metalDark);
        endCap.position.copy(tip);
        this.add(endCap);
      }
      rig.spreaders.push({ y, halfWidth: half, x });
    });

    // Masthead crane & fittings
    const head = mastHeadY;
    const crane = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.1, 0.18), mats.mast);
    crane.position.set(mx - 0.12, head + 0.05, 0);
    tagMesh(crane, 'mast', 'boat_mast_crane');
    this.add(crane);

    const platform = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 0.3, 12), mats.metalDark);
    platform.position.set(mx, head + 0.28, 0);
    tagMesh(platform, 'mast', 'boat_mast_platform');
    this.add(platform);

    // Antenna / windex
    const antenna = cylinderBetween(
      new THREE.Vector3(mx, head + 0.4, 0),
      new THREE.Vector3(mx, head + 1.05, 0),
      0.012, 8
    );
    antenna.material = mats.metalDark; // cylinderBetween leaves three's default unlit white
    tagMesh(antenna, 'mast', 'boat_mast_antenna');
    this.add(antenna);
    const windex = cylinderBetween(
      new THREE.Vector3(mx - 0.28, head + 0.86, 0),
      new THREE.Vector3(mx + 0.28, head + 0.86, 0),
      0.008, 6
    );
    windex.material = mats.metalDark; // cylinderBetween leaves three's default unlit white
    tagMesh(windex, 'mast', 'boat_mast_windex');
    this.add(windex);

    // Navigation light
    const navLight = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 8), mats.metalPolished);
    navLight.position.set(mx + 0.02, head - 0.35, 0.09);
    this.add(navLight);

    // Gooseneck fitting
    const goose = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.18, 0.2), mats.metalDark);
    goose.position.set(mx - 0.1, rig.boomY, 0);
    tagMesh(goose, 'mast', 'boat_mast_gooseneck');
    this.add(goose);

    tag(this, 'mast', 'boat_mast');
  }
}
