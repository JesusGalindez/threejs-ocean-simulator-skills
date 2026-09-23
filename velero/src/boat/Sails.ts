/**
 * Sails — the main sail and the genoa/jib are real subdivided cloth
 * surfaces (indexed BufferGeometry grids) with draft/twist billow,
 * panel-seam textures and free leech lines. Each sail hangs on a pivot
 * group (luff line / tack) so future wind deformation is a rotation away.
 */
import * as THREE from 'three';
import { DETAIL, type SailboatConfig } from '../config/boatParameters';
import { makeGridSurface, makeTube, tag, tagMesh } from '../utils/geometry';
import type { BoatMaterials } from '../materials/boatMaterials';
import type { RigPoints } from './Mast';

/**
 * Roach (m) of the mainsail leech at height fraction v. One definition for the
 * cloth, the leech line and the battens (it was written out three times).
 */
const ROACH = 0.56;
const roachAt = (v: number) => ROACH * Math.sin(Math.PI * Math.pow(v, 0.92)) * (1 - 0.25 * v);

/** Mainsail: luff on the mast, foot on the boom, roached leech. */
export class MainSail extends THREE.Group {
  sailPivot: THREE.Group = new THREE.Group();
  constructor(cfg: SailboatConfig, mats: BoatMaterials, rig: RigPoints) {
    super();
    const d = DETAIL[cfg.detailLevel];
    const { mastX: mx, boomY, mastHeadY } = rig;

    const tackY = boomY + 0.05;
    const headY = mastHeadY - 0.85;
    const clewY = boomY + 0.16;
    const clewChord = cfg.boomLength - 0.22;

    this.position.set(mx, 0, 0);
    tag(this, 'main_sail', 'boat_main_sail');

    const geo = makeGridSurface(
      0, 1, d.sailU,
      0, 1, d.sailV,
      (u, v) => {
        // Luff in the mast track, on the aft face (+0.06 put it inside the spar).
        const luffX = -0.1;
        const chord = clewChord * Math.pow(1 - v, 1.02);
        const roach = roachAt(v);
        const leechX = -(chord + roach);
        const leechY = clewY + (headY - clewY) * v - roach * 0.12;
        const luffY = tackY + (headY - tackY) * v;
        const x = luffX + (leechX - luffX) * u;
        const y = luffY + (leechY - luffY) * u + 0.015 * Math.sin(Math.PI * u) * (1 - v);
        // Draft of a membrane pinned along the luff (u=0) AND the foot (v=0):
        // billow vanishes on both fixed edges, peaks mid chord, eases aloft (twist).
        const footLift = 1 - Math.pow(1 - v, 1.5);
        const depth = 0.3 * (1 - 0.45 * v) + 0.03;
        const z = depth * Math.sin(Math.PI * u) * footLift;
        return new THREE.Vector3(x, y, z);
      }
    );
    const cloth = tagMesh(new THREE.Mesh(geo, mats.sail), 'main_sail', 'boat_main_sail_cloth');
    cloth.castShadow = true;
    this.sailPivot.add(cloth);

    // Free leech line (sail rim cord)
    const leechPts: THREE.Vector3[] = [];
    for (let i = 0; i <= 24; i++) {
      const v = i / 24;
      const chord = clewChord * Math.pow(1 - v, 1.02);
      const roach = roachAt(v);
      leechPts.push(new THREE.Vector3(-(chord + roach), clewY + (headY - clewY) * v - roach * 0.12, 0.02));
    }
    const line = tagMesh(new THREE.Mesh(makeTube(leechPts, 0.012, 24, 5), mats.rope), 'main_sail', 'boat_main_sail_leech_line');
    line.castShadow = false;
    this.sailPivot.add(line);

    // Battens in the roach
    for (const v of [0.32, 0.5, 0.66, 0.8]) {
      const chord = clewChord * Math.pow(1 - v, 1.02);
      const roach = roachAt(v);
      const leechX = -(chord + roach);
      const y = clewY + (headY - clewY) * v - roach * 0.12;
      const innerZ = 0.16 * (1 - v) + 0.03;
      const batten = tagMesh(
        new THREE.Mesh(makeTube([
          new THREE.Vector3(leechX + 0.8, y, innerZ),
          new THREE.Vector3(leechX - 0.02, y, 0.02),
        ], 0.009, 4, 4), mats.rope),
        'main_sail', 'boat_main_sail_batten'
      );
      batten.castShadow = false;
      this.sailPivot.add(batten);
    }

    this.add(this.sailPivot);
  }

  updateSails(time: number, strength: number) {
    // Prepared for future cloth simulation: gentle luff around the luff axis.
    this.sailPivot.rotation.y = 0.012 * Math.sin(time * 0.7) * strength;
  }
}

/** Genoa / jib: luff on the forestay, clew overlapping the mainsail. */
export class Jib extends THREE.Group {
  sailPivot: THREE.Group = new THREE.Group();
  constructor(cfg: SailboatConfig, mats: BoatMaterials, rig: RigPoints, tack: THREE.Vector3) {
    super();
    const d = DETAIL[cfg.detailLevel];

    // The head sits a little down the forestay, ahead of the mast: with the head
    // AT the tang the upper leech crossed the mast plane inside the spar.
    const head = rig.forestayHead.clone().lerp(tack, 0.4 / rig.forestayHead.distanceTo(tack));
    const clew = rig.jibClew.clone();

    this.position.copy(tack);
    tag(this, 'jib', 'boat_jib');

    const H = head.clone().sub(tack);
    const C = clew.clone().sub(tack);

    const geo = makeGridSurface(
      0, 1, d.sailV,
      0, 1, d.sailU,
      (s, w) => {
        const luff = H.clone().multiplyScalar(s);
        const leechEdge = C.clone().lerp(H, s);
        const p = luff.lerp(leechEdge, w);
        const belly = 0.5 * Math.sin(Math.PI * w) * Math.min(1, s * 1.25) * (1 - 0.3 * s);
        p.z += belly;
        // Slight foot curve
        p.y += 0.04 * Math.sin(Math.PI * w) * (1 - s);
        return p;
      }
    );
    const cloth = tagMesh(new THREE.Mesh(geo, mats.sailJib), 'jib', 'boat_jib_cloth');
    this.sailPivot.add(cloth);

    // Leech & foot lines
    const leechPts: THREE.Vector3[] = [];
    const footPts: THREE.Vector3[] = [];
    for (let i = 0; i <= 24; i++) {
      const s = i / 24;
      leechPts.push(C.clone().lerp(H, s));
      footPts.push(C.clone().multiplyScalar(s));
    }
    const leechLine = tagMesh(new THREE.Mesh(makeTube(leechPts, 0.011, 24, 5), mats.rope), 'jib', 'boat_jib_leech_line');
    leechLine.castShadow = false;
    const footLine = tagMesh(new THREE.Mesh(makeTube(footPts, 0.011, 24, 5), mats.rope), 'jib', 'boat_jib_foot_line');
    footLine.castShadow = false;
    this.sailPivot.add(leechLine, footLine);

    // Telltales
    for (const s of [0.35, 0.6, 0.82]) {
      const p = H.clone().multiplyScalar(s);
      const tell = tagMesh(
        new THREE.Mesh(makeTube([p.clone(), p.clone().add(new THREE.Vector3(0.05, -0.28, 0.05))], 0.004, 3, 4), mats.rope),
        'jib', 'boat_jib_telltale'
      );
      tell.castShadow = false;
      this.sailPivot.add(tell);
    }

    this.add(this.sailPivot);
  }

  updateSails(time: number, strength: number) {
    this.sailPivot.rotation.y = 0.02 * Math.sin(time * 0.55 + 1.2) * strength;
  }
}
