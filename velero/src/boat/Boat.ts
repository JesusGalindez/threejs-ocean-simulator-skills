/**
 * Sailboat — top-level semantic assembly.
 *
 *   boat
 *   ├── boat_hull
 *   ├── boat_keel
 *   ├── boat_rudder
 *   ├── boat_deck
 *   ├── boat_cabin
 *   ├── boat_cockpit  (wheels, seats, console)
 *   ├── boat_mast
 *   ├── boat_boom
 *   ├── boat_rigging  (forestay / backstay / shrouds / control lines)
 *   ├── boat_main_sail
 *   ├── boat_jib
 *   └── boat_deck_equipment (hatches / winches / cleats / rails)
 *
 * Every node is an independent THREE.Group with semantic naming &
 * userData metadata, so each part can be shown/hidden, transformed,
 * replaced, animated or exported on its own.
 */
import * as THREE from 'three';
import { boatConfig, type SailboatConfig } from '../config/boatParameters';
import { createBoatMaterials, type BoatMaterials } from '../materials/boatMaterials';
import { HullProfile } from './hullProfile';
import { Hull } from './Hull';
import { Deck } from './Deck';
import { Cabin } from './Cabin';
import { Cockpit } from './Cockpit';
import { Keel } from './Keel';
import { Rudder } from './Rudder';
import { Mast, type RigPoints } from './Mast';
import { Boom } from './Boom';
import { Rigging } from './Rigging';
import { MainSail, Jib } from './Sails';
import { DeckEquipment } from './DeckEquipment';
import { Interior } from './Interior';

export interface ExplodeInfo {
  group: THREE.Group;
  offset: THREE.Vector3;
  home: THREE.Vector3;
}

export class Sailboat extends THREE.Group {
  readonly cfg: SailboatConfig;
  readonly mats: BoatMaterials;
  readonly profile: HullProfile;
  readonly rig: RigPoints;
  readonly tack: THREE.Vector3;

  components: Record<string, THREE.Group> = {};
  explodeInfos: ExplodeInfo[] = [];

  cockpit!: Cockpit;
  mainSail!: MainSail;
  jib!: Jib;

  constructor(cfg: Partial<SailboatConfig> = {}) {
    super();
    this.cfg = { ...boatConfig, ...cfg };
    this.name = 'Sailboat';
    this.userData = { type: 'sailboat_asset', semanticClass: 'sailboat', editable: true, version: '1.0.0' };

    this.mats = createBoatMaterials(this.cfg);
    this.profile = new HullProfile(this.cfg);

    const mastT = this.cfg.mastStation;
    const mastX = this.profile.x(mastT);
    const mastBaseY = this.profile.deckPoint(mastT, 0).y;
    const mastHeadY = mastBaseY + this.cfg.mastHeight;
    const boomY = mastBaseY + this.cfg.boomHeightAboveDeck;

    this.rig = {
      mastX,
      mastBaseY,
      mastHeadY,
      boomY,
      boomEndX: mastX - this.cfg.boomLength,
      // Forestay tang on the FRONT face of the mast (aft of the axis it ran
      // through the spar).
      forestayHead: new THREE.Vector3(mastX + 0.06, mastHeadY - 0.2, 0),
      // Backstay on the aft end of the masthead crane (the crane exists to give
      // the mainsail roach clearance; from the mast axis the leech hit the wire).
      backstayHead: new THREE.Vector3(mastX - 0.36, mastHeadY + 0.05, 0),
      spreaders: [],
      // Off the centerline: on it, the genoa foot ran straight through the mast.
      jibClew: new THREE.Vector3(mastX - 1.35 * this.profile.sx, boomY + 0.5, 0.9 * this.profile.sz),
    };

    // Jib tack at the bow pulpit / forestay fitting.
    this.tack = new THREE.Vector3(
      this.profile.x(0.99) + this.profile.rakeX(0.99, 1) + 0.22,
      this.profile.deckEdgeY(0.99) + 0.74,
      0
    );

    // ---- Assembly in silhouette/proportion priority order ---------------------
    const hull = new Hull(this.cfg, this.mats);
    const keel = new Keel(this.cfg, this.mats);
    const rudder = new Rudder(this.cfg, this.mats);
    const deck = new Deck(this.cfg, this.mats);
    const cabin = new Cabin(this.cfg, this.mats);
    this.cockpit = new Cockpit(this.cfg, this.mats);
    const mast = new Mast(this.cfg, this.mats, this.rig);
    const boom = new Boom(this.cfg, this.mats, this.rig);
    const rigging = new Rigging(this.cfg, this.mats, this.rig, this.tack);
    this.mainSail = new MainSail(this.cfg, this.mats, this.rig);
    this.jib = new Jib(this.cfg, this.mats, this.rig, this.tack);
    const equipment = new DeckEquipment(this.cfg, this.mats);
    const interior = new Interior(this.cfg, this.mats);

    this.register('hull', hull, new THREE.Vector3(0, 0, 0));
    this.register('keel', keel, new THREE.Vector3(0, -1.9, 0));
    this.register('rudder', rudder, new THREE.Vector3(-1.0, -1.4, 0));
    this.register('deck', deck, new THREE.Vector3(0, 1.0, 0));
    this.register('cabin', cabin, new THREE.Vector3(0, 2.1, 0));
    this.register('cockpit', this.cockpit, new THREE.Vector3(0, 1.0, -1.7));
    this.register('mast', mast, new THREE.Vector3(0, 1.7, 0));
    this.register('boom', boom, new THREE.Vector3(0, 2.4, 1.1));
    this.register('rigging', rigging, new THREE.Vector3(0, 0.5, 0));
    this.register('mainSail', this.mainSail, new THREE.Vector3(0, 0.6, 1.9));
    this.register('jib', this.jib, new THREE.Vector3(0, 1.0, -2.0));
    this.register('details', equipment, new THREE.Vector3(0, 1.5, 0));
    this.register('interior', interior, new THREE.Vector3(0, -2.8, 0));

    this.add(
      hull, keel, rudder, deck, cabin, this.cockpit,
      mast, boom, rigging, this.mainSail, this.jib, equipment, interior
    );
  }

  private register(name: string, group: THREE.Group, offset: THREE.Vector3) {
    group.userData.componentId = name;
    this.components[name] = group;
    this.explodeInfos.push({
      group,
      offset,
      home: group.position.clone(),
    });
  }

  setComponentVisible(name: string, visible: boolean) {
    const g = this.components[name];
    if (g) g.visible = visible;
  }

  /** 0 = assembled, 1 = fully exploded inspection layout. */
  setExplode(factor: number) {
    for (const info of this.explodeInfos) {
      info.group.position
        .copy(info.home)
        .addScaledVector(info.offset, factor);
    }
  }

  /** Future animation hooks (prepared architecture). */
  updateWind(time: number, strength: number) {
    if (this.components.mainSail.visible) this.mainSail.updateSails(time, strength);
    if (this.components.jib.visible) this.jib.updateSails(time, strength);
  }

  updateSteering(angle: number) {
    this.cockpit.updateSteering(angle);
  }
}
