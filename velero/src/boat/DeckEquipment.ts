/**
 * DeckEquipment — secondary/tertiary detail layer ("Details"):
 * stanchions + lifelines/pulpits (instanced), deck hatches, winches,
 * cleats, anchor gear at the bow, cabin handrails, hull portlights,
 * the swim platform and the mainsheet traveler track.
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { DETAIL, type SailboatConfig } from '../config/boatParameters';
import { HullProfile } from './hullProfile';
import { cylinderBetween, makeTube, tag, tagMesh } from '../utils/geometry';
import type { BoatMaterials } from '../materials/boatMaterials';
import { mainsheetX } from './Boom';
import { cabinRoofY, cabinRoofYAt } from './Cabin';

export class DeckEquipment extends THREE.Group {
  readonly profile: HullProfile;
  constructor(cfg: SailboatConfig, mats: BoatMaterials) {
    super();
    this.profile = new HullProfile(cfg);
    const p = this.profile;
    const d = DETAIL[cfg.detailLevel];

    // -----------------------------------------------------------------------
    // Lifeline stanchions (instanced cylinders) + tubular rails
    // -----------------------------------------------------------------------
    const railH = 0.72;
    const tPositions: number[] = [];
    for (let t = 0.07; t <= 0.95; t += d.railSpacing / cfg.length) tPositions.push(Math.min(0.95, t));
    tPositions.push(0.95);

    const tipAt = (t: number, side: number) => {
      const b = p.halfBeam(t) * 0.99;
      return new THREE.Vector3(p.x(t) + p.rakeX(t, 1) * 0.9, p.deckEdgeY(t) + railH, side * b);
    };
    const baseAt = (t: number, side: number) => {
      const b = p.halfBeam(t) * 0.99;
      return new THREE.Vector3(p.x(t) + p.rakeX(t, 1) * 0.9, p.deckEdgeY(t) - 0.02, side * b);
    };

    const stGeo = new THREE.CylinderGeometry(0.016, 0.016, railH, 8);
    const nSt = tPositions.length * 2 + 2;
    const stanchions = new THREE.InstancedMesh(stGeo, mats.metalPolished, nSt);
    const m4 = new THREE.Matrix4();
    let inst = 0;
    for (const t of tPositions) {
      for (const side of [-1, 1]) {
        const base = baseAt(t, side);
        m4.makeTranslation(base.x, base.y + railH / 2, base.z);
        stanchions.setMatrixAt(inst++, m4);
      }
    }
    // Bow & stern center stanchions
    const bowC = new THREE.Vector3(p.x(0.985) + p.rakeX(0.985, 1) + 0.32, p.deckEdgeY(0.985) - 0.02, 0);
    const sternC = new THREE.Vector3(p.x(0.015) - 0.32, p.deckEdgeY(0.015) - 0.02, 0);
    m4.makeTranslation(bowC.x, bowC.y + railH / 2, bowC.z);
    stanchions.setMatrixAt(inst++, m4);
    m4.makeTranslation(sternC.x, sternC.y + railH / 2, sternC.z);
    stanchions.setMatrixAt(inst++, m4);
    stanchions.instanceMatrix.needsUpdate = true;
    stanchions.castShadow = true;
    tag(stanchions, 'deck_equipment', 'boat_rail_stanchions');
    this.add(stanchions);

    // Side lifelines
    for (const side of [-1, 1] as const) {
      const pts = tPositions.map((t) => tipAt(t, side));
      const rail = tagMesh(
        new THREE.Mesh(makeTube(pts, 0.017, 60, 6), mats.metalPolished),
        'deck_equipment',
        `boat_lifeline_${side < 0 ? 'port' : 'starboard'}`
      );
      rail.castShadow = false;
      this.add(rail);
    }
    // Bow pulpit & stern pushpit U-wraps
    const bowTop = bowC.clone(); bowTop.y += railH;
    const sternTop = sternC.clone(); sternTop.y += railH;
    const pulpit = tagMesh(new THREE.Mesh(
      makeTube([tipAt(0.95, -1), bowTop, tipAt(0.95, 1)], 0.019, 24, 6),
      mats.metalPolished), 'deck_equipment', 'boat_bow_pulpit');
    const pushpit = tagMesh(new THREE.Mesh(
      makeTube([tipAt(tPositions[0], -1), sternTop, tipAt(tPositions[0], 1)], 0.019, 24, 6),
      mats.metalPolished), 'deck_equipment', 'boat_stern_pushpit');
    pulpit.castShadow = pushpit.castShadow = false;
    this.add(pulpit, pushpit);

    // -----------------------------------------------------------------------
    // Deck hatches (foredeck)
    // -----------------------------------------------------------------------
    const addHatch = (t: number, sx: number, sz: number) => {
      const c = p.deckPoint(t, 0);
      const frame = new THREE.Mesh(new RoundedBoxGeometry(sx + 0.09, 0.025, sz + 0.09, 2, 0.02), mats.metalPolished);
      frame.position.set(c.x, c.y + 0.012, 0);
      tagMesh(frame, 'deck_equipment', 'boat_deck_hatch_frame');
      const glass = new THREE.Mesh(new RoundedBoxGeometry(sx, 0.03, sz, 2, 0.015), mats.glass);
      glass.position.set(c.x, c.y + 0.02, 0);
      tagMesh(glass, 'deck_equipment', 'boat_deck_hatch');
      glass.castShadow = false;
      this.add(frame, glass);
    };
    addHatch(0.72, 0.62, 0.52);
    addHatch(0.85, 0.58, 0.48);
    addHatch(0.94, 0.4, 0.36);

    // -----------------------------------------------------------------------
    // Winches
    // -----------------------------------------------------------------------
    const addWinch = (x: number, y: number, z: number, name: string) => {
      const g = new THREE.Group();
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.11, 0.07, 18), mats.metalDark);
      base.position.y = 0.035;
      const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, 0.14, 18), mats.metalDark);
      drum.position.y = 0.12;
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.082, 0.02, 18), mats.metalPolished);
      cap.position.y = 0.2;
      g.add(base, drum, cap);
      g.position.set(x, y, z);
      tag(g, 'deck_equipment', name);
      g.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; } });
      this.add(g);
    };
    const mastT = cfg.mastStation;
    const deckMast = p.deckPoint(mastT, 0).y;

    // White mast-base pad / bridge deck panel
    {
      const c = p.deckPoint(mastT, 0);
      const pad = new THREE.Mesh(new RoundedBoxGeometry(1.15, 0.05, 1.05, 2, 0.03), mats.cabinWhite);
      pad.position.set(c.x - 0.1, c.y + 0.01, 0);
      tagMesh(pad, 'deck_equipment', 'boat_deck_mast_pad');
      this.add(pad);
    }
    addWinch(p.x(0.22), p.deckPoint(0.22, 0).y, 1.0 * p.sz, 'boat_winch_cockpit_starboard');
    addWinch(p.x(0.22), p.deckPoint(0.22, 0).y, -1.0 * p.sz, 'boat_winch_cockpit_port');
    addWinch(p.x(mastT - 0.08), deckMast, 1.02 * p.sz, 'boat_winch_mast_starboard');
    addWinch(p.x(mastT - 0.08), deckMast, -1.02 * p.sz, 'boat_winch_mast_port');

    // -----------------------------------------------------------------------
    // Cleats (bow + stern)
    // -----------------------------------------------------------------------
    const addCleat = (x: number, y: number, z: number, name: string) => {
      const g = new THREE.Group();
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.04, 0.09), mats.metalPolished);
      base.position.y = 0.02;
      const cross = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.22, 10), mats.metalPolished);
      cross.rotation.x = Math.PI / 2;
      cross.position.y = 0.06;
      g.add(base, cross);
      g.position.set(x, y, z);
      tag(g, 'deck_equipment', name);
      g.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.castShadow = true; });
      this.add(g);
    };
    addCleat(p.x(0.965), p.deckPoint(0.965, 0).y, 0.32 * p.sz, 'boat_cleat_bow_starboard');
    addCleat(p.x(0.965), p.deckPoint(0.965, 0).y, -0.32 * p.sz, 'boat_cleat_bow_port');
    addCleat(p.x(0.03), p.deckPoint(0.03, 0).y, 1.15 * p.sz, 'boat_cleat_stern_starboard');
    addCleat(p.x(0.03), p.deckPoint(0.03, 0).y, -1.15 * p.sz, 'boat_cleat_stern_port');

    // -----------------------------------------------------------------------
    // Anchor roller & anchor on the bow
    // -----------------------------------------------------------------------
    {
      const tip = p.deckPoint(0.99, 0);
      const roller = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.18, 12), mats.metalPolished);
      roller.rotation.x = Math.PI / 2;
      roller.position.set(tip.x + 0.28, tip.y + 0.12, 0);
      tagMesh(roller, 'deck_equipment', 'boat_anchor_roller');
      const stock = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.05, 0.12), mats.metalDark);
      stock.position.set(tip.x + 0.42, tip.y - 0.02, 0);
      tagMesh(stock, 'deck_equipment', 'boat_anchor');
      const shank = cylinderBetween(
        new THREE.Vector3(tip.x + 0.18, tip.y + 0.05, 0),
        new THREE.Vector3(tip.x + 0.46, tip.y - 0.02, 0),
        0.02, 8
      );
      shank.material = mats.metalDark; // cylinderBetween leaves three's default unlit white
      tagMesh(shank, 'deck_equipment', 'boat_anchor_shank');
      this.add(roller, stock, shank);
    }

    // -----------------------------------------------------------------------
    // Cabin-top handrails
    // -----------------------------------------------------------------------
    for (const side of [-1, 1] as const) {
      const ts = [0.28, 0.36, 0.44];
      const posts: THREE.Vector3[] = [];
      for (const t of ts) {
        // Standing on the crowned roof itself (deck + 0.7 left them floating).
        const z = side * 0.42 * p.sz;
        const roofY = cabinRoofYAt(p, t, z);
        const base = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.09, 8), mats.metalPolished);
        base.position.set(p.x(t), roofY + 0.045, z);
        tagMesh(base, 'deck_equipment', `boat_handrail_post_${side < 0 ? 'port' : 'starboard'}`);
        this.add(base);
        posts.push(new THREE.Vector3(p.x(t), roofY + 0.1, z));
      }
      const rail = tagMesh(new THREE.Mesh(makeTube(posts, 0.016, 12, 6), mats.metalPolished),
        'deck_equipment', `boat_handrail_${side < 0 ? 'port' : 'starboard'}`);
      rail.castShadow = false;
      this.add(rail);
    }

    // -----------------------------------------------------------------------
    // Hull side portlights
    // -----------------------------------------------------------------------
    for (const side of [-1, 1] as const) {
      for (const t of [0.12, 0.18, 0.235]) {
        const y = p.deckEdgeY(t) - 0.82;
        const hf = (y - p.bottomY(t)) / Math.max(0.001, p.deckEdgeY(t) - p.bottomY(t));
        const pt = new THREE.Vector3(p.x(t) + p.rakeX(t, hf), y, side * p.halfWidthAt(t, y));
        const win = new THREE.Mesh(new RoundedBoxGeometry(0.34, 0.15, 0.03, 2, 0.04), mats.glass);
        win.position.set(pt.x, pt.y, pt.z + side * 0.015);
        win.rotation.y = 0; // topsides are vertical here: flush with the shell
        tagMesh(win, 'deck_equipment', `boat_portlight_${side < 0 ? 'port' : 'starboard'}`);
        win.castShadow = false;
        this.add(win);
      }
    }

    // -----------------------------------------------------------------------
    // Swim platform at the transom
    // -----------------------------------------------------------------------
    {
      const t = 0.02;
      // Just clear of the design waterline (y = 0), where a swim platform works.
      const y = 0.3;
      const x = p.x(t) - 0.45;
      const plat = new THREE.Mesh(new RoundedBoxGeometry(0.78, 0.08, 2.6 * p.sz, 2, 0.03), mats.cabinWhite);
      plat.position.set(x, y, 0);
      tagMesh(plat, 'deck_equipment', 'boat_swim_platform');
      const teakTop = new THREE.Mesh(new RoundedBoxGeometry(0.72, 0.025, 2.5 * p.sz, 2, 0.02), mats.deckTeak);
      teakTop.position.set(x, y + 0.05, 0);
      tagMesh(teakTop, 'deck_equipment', 'boat_swim_platform_teak');
      this.add(plat, teakTop);
    }

    // -----------------------------------------------------------------------
    // Mainsheet traveler on the coachroof, under the boom bail
    // -----------------------------------------------------------------------
    {
      const x = mainsheetX(cfg, p.x(cfg.mastStation));
      const y = cabinRoofY(p, p.tFromX(x)) + 0.03;
      const track = cylinderBetween(
        new THREE.Vector3(x, y, -0.35 * p.sz), new THREE.Vector3(x, y, 0.35 * p.sz), 0.02, 10
      );
      track.material = mats.metalPolished; // cylinderBetween leaves three's default unlit white
      tagMesh(track, 'deck_equipment', 'boat_traveler_track');
      const car = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.07, 0.16), mats.metalDark);
      car.position.set(x, y + 0.03, 0);
      tagMesh(car, 'deck_equipment', 'boat_traveler_car');
      this.add(track, car);
    }

    tag(this, 'deck_equipment', 'boat_deck_equipment');
  }
}
