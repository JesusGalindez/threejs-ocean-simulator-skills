/**
 * Deck — cambered deck shell that follows the hull's sheer, with a true
 * cockpit opening cut out of the grid and a recessed cockpit well
 * (sole + four sloped walls) built into the hole.
 */
import * as THREE from 'three';
import { DETAIL, type SailboatConfig } from '../config/boatParameters';
import { HullProfile } from './hullProfile';
import { makeGridSurface, makeRibbon, tag, tagMesh } from '../utils/geometry';
import type { BoatMaterials } from '../materials/boatMaterials';

export const COCKPIT = {
  t0: 0.035,
  // Forward wall on the coachroof's aft face (t = 0.2): at 0.215 the cabin's
  // aft end stood over the well. Near-vertical walls leave room for seats.
  t1: 0.2,
  qSide: 0.58,
  floorT0: 0.055,
  floorT1: 0.185,
  floorQ: 0.52,
  depth: 0.62,
};

export class Deck extends THREE.Group {
  readonly profile: HullProfile;
  constructor(cfg: SailboatConfig, mats: BoatMaterials) {
    super();
    this.profile = new HullProfile(cfg);
    const d = DETAIL[cfg.detailLevel];
    const p = this.profile;

    // ---- Main teak deck with cockpit hole --------------------------------------
    const deckGeo = makeGridSurface(
      0, 1, d.deckX,
      -1, 1, 22,
      (t, q) => p.deckPoint(t, q),
      (t, q) =>
        t > COCKPIT.t0 && t < COCKPIT.t1 &&
        Math.abs(q) < COCKPIT.qSide + 0.02
    );
    const deck = tagMesh(new THREE.Mesh(deckGeo, mats.deckTeak), 'deck', 'boat_deck_surface');
    this.add(deck);

    // ---- Cockpit sole -----------------------------------------------------------
    const soleY = (t: number) => p.deckEdgeY(t) - COCKPIT.depth;
    const soleGeo = makeGridSurface(
      COCKPIT.floorT0, COCKPIT.floorT1, 12,
      -COCKPIT.floorQ, COCKPIT.floorQ, 8,
      (t, q) => new THREE.Vector3(p.x(t), soleY(t) + 0.02 + 0.02 * (1 - q * q), q * p.halfBeam(t) * 0.965)
    );
    const sole = tagMesh(new THREE.Mesh(soleGeo, mats.deckTeakDark), 'deck', 'boat_deck_cockpit_sole');
    this.add(sole);

    // ---- Cockpit well walls -----------------------------------------------------
    const sideTopP: THREE.Vector3[] = [];
    const sideBotP: THREE.Vector3[] = [];
    const sideTopS: THREE.Vector3[] = [];
    const sideBotS: THREE.Vector3[] = [];
    const n = 14;
    for (let i = 0; i <= n; i++) {
      const t = COCKPIT.t0 + ((COCKPIT.t1 - COCKPIT.t0) * i) / n;
      const b = p.halfBeam(t) * 0.965;
      const top = p.deckPoint(t, -COCKPIT.qSide);
      sideTopP.push(top);
      sideBotP.push(new THREE.Vector3(p.x(t), soleY(t), -COCKPIT.floorQ * b / Math.max(0.001, COCKPIT.qSide)));
      const topS = p.deckPoint(t, COCKPIT.qSide);
      sideTopS.push(topS);
      sideBotS.push(new THREE.Vector3(p.x(t), soleY(t), COCKPIT.floorQ * b / Math.max(0.001, COCKPIT.qSide)));
    }
    // floor q in absolute z: qFloor*b
    sideBotP.forEach((v, i) => { v.z = -COCKPIT.floorQ * p.halfBeam(COCKPIT.t0 + ((COCKPIT.t1-COCKPIT.t0)*i)/n) * 0.965; });
    sideBotS.forEach((v, i) => { v.z =  COCKPIT.floorQ * p.halfBeam(COCKPIT.t0 + ((COCKPIT.t1-COCKPIT.t0)*i)/n) * 0.965; });

    const wallP = tagMesh(new THREE.Mesh(makeRibbon(sideTopP, sideBotP), mats.hull), 'deck', 'boat_deck_cockpit_wall_port');
    const wallS = tagMesh(new THREE.Mesh(makeRibbon(sideTopS, sideBotS, true), mats.hull), 'deck', 'boat_deck_cockpit_wall_starboard');
    this.add(wallP, wallS);

    // Front & aft walls. The forward wall carries the companionway opening.
    const endWall = (
      tTop: number, tBot: number, flip: boolean, name: string, gap = 0
    ) => {
      const ranges: Array<[number, number]> =
        gap > 0
          ? [[-COCKPIT.qSide, -gap], [gap, COCKPIT.qSide]]
          : [[-COCKPIT.qSide, COCKPIT.qSide]];
      ranges.forEach(([q0, q1], ri) => {
        const top: THREE.Vector3[] = [];
        const bot: THREE.Vector3[] = [];
        for (let i = 0; i <= 8; i++) {
          const q = q0 + ((q1 - q0) * i) / 8;
          top.push(p.deckPoint(tTop, q));
          const z = q * (COCKPIT.floorQ / COCKPIT.qSide) * p.halfBeam(tBot) * 0.965;
          bot.push(new THREE.Vector3(p.x(tBot), soleY(tBot), z));
        }
        this.add(tagMesh(
          new THREE.Mesh(makeRibbon(top, bot, flip), mats.hull), 'deck',
          ranges.length > 1 ? `${name}_${ri === 0 ? 'port' : 'starboard'}` : name
        ));
      });
    };
    endWall(COCKPIT.t1, COCKPIT.floorT1, false, 'boat_deck_cockpit_wall_forward', 0.3);
    endWall(COCKPIT.t0, COCKPIT.floorT0, true, 'boat_deck_cockpit_wall_aft');

    tag(this, 'deck', 'boat_deck');
  }
}
