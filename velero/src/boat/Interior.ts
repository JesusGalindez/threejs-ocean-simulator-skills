/**
 * Interior — fully habitable accommodation built INSIDE the hull:
 *
 *   boat_interior
 *   ├── sole (raised cabin sole + bilge hatch)
 *   ├── aft_cabin      (quarter double berth under the cockpit)
 *   ├── companionway   (steps + stringers + mast compression post)
 *   ├── galley         (L-counter, sink, faucets, 2-burner stove, fridge)
 *   ├── nav_station    (chart desk, seat, instrument screen)
 *   ├── saloon         (two settees / berths, drop-leaf table, backrests)
 *   ├── head           (marine toilet, basin, hanging locker, bulkheads)
 *   ├── forward_cabin  (V-berth, pillows, shelves, chain locker)
 *   └── lighting       (overhead lenses + warm point lights)
 *
 * All furniture is derived from the hull's real inner cross-sections, so
 * everything sits within the shell and stays perfectly symmetric.
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { type SailboatConfig } from '../config/boatParameters';
import { HullProfile } from './hullProfile';
import {
  cylinderBetween, makeTube, panelFromSection, plateFromFootprint,
  tag, tagMesh,
} from '../utils/geometry';
import type { BoatMaterials } from '../materials/boatMaterials';

import { COCKPIT } from './Deck';

/**
 * Furniture is laid out in a FLOOR FRAME: the 12 × 3.7 m reference plan with
 * the cabin sole at SOLE_TOP. The group is lifted so that sole lands where the
 * hull puts it (`dF`) and stretched in plan by length/12 and beam/3.7 (heights
 * are never scaled); hull queries convert frame coordinates to boat ones.
 */
const SOLE_TOP = -0.28;

export class Interior extends THREE.Group {
  readonly profile: HullProfile;
  constructor(cfg: SailboatConfig, mats: BoatMaterials) {
    super();
    this.profile = new HullProfile(cfg);
    const p = this.profile;

    // Cabin sole ~1.2 m under the midship sheer (≈1.9 m standing headroom under
    // the coachroof), never closer than 0.35 m to the canoe-body bottom.
    const soleY = Math.max(p.deckEdgeY(0.5) - 1.2, p.bottomY(0.5) + 0.35);
    const dF = soleY - SOLE_TOP;          // floor frame -> boat coordinates
    this.position.y = dF;
    const sx = p.sx;
    const sz = p.sz;
    this.scale.set(sx, 1, sz);
    // Things hung from the deck or the coachroof follow the sheer instead.
    const dR = p.deckEdgeY(0.5) - 0.45;   // 0.45 = midship sheer of the floor-frame layout

    const wAt = (x: number, y: number) => p.innerHalfWidth(p.tFromX(x * sx), y + dF) / sz;
    // Forward-most x where the shell is still `w` wide at height y (the hull
    // bottom rises toward the stem, so floors and berths must stop there).
    const fwdLimit = (y: number, w: number) => {
      let x = p.x(0.5) / sx;
      while (x * sx < p.x(1) && p.halfWidthAt(p.tFromX(x * sx), y + dF) / sz - 0.04 > w) x += 0.02;
      return x - 0.02;
    };
    // Door head height at station x: tall enough to walk through, below the deck.
    const doorTop = (x: number) => Math.min(p.deckEdgeY(p.tFromX(x * sx)) - dF - 0.15, SOLE_TOP + 1.85);
    // Bulkhead outline (z, y) in the floor frame at frame station x.
    const outlineAt = (x: number, inset: number) =>
      p.bulkheadOutline(p.tFromX(x * sx), SOLE_TOP - 0.02 + dF, inset).map(([z, y]): [number, number] => [z / sz, y]);

    const box = (
      sx: number, sy: number, sz: number, x: number, y: number, z: number,
      mat: THREE.Material, name: string, parent: THREE.Group = this
    ) => {
      const r = Math.max(0.004, Math.min(0.02, sx, sy, sz) * 0.3);
      const m = new THREE.Mesh(new RoundedBoxGeometry(sx, sy, sz, 2, r), mat);
      m.position.set(x, y, z);
      tagMesh(m, 'interior', name);
      parent.add(m);
      return m;
    };

    const plate = (
      pts: Array<[number, number]>, topY: number, thick: number,
      mat: THREE.Material, name: string, parent: THREE.Group = this
    ) => {
      const m = new THREE.Mesh(plateFromFootprint(pts, thick), mat);
      m.position.y = topY;
      tagMesh(m, 'interior', name);
      parent.add(m);
      return m;
    };

    const panel = (
      x: number, holes: Array<{ z0: number; z1: number; y0: number; y1: number }>, name: string
    ) => {
      // Outline and holes in boat heights; the mesh cancels the group lift.
      const outline = outlineAt(x, 0.94);
      const m = new THREE.Mesh(panelFromSection(outline, 0.05,
        holes.map((h) => ({ ...h, y0: h.y0 + dF, y1: h.y1 + dF }))), mats.bulkhead);
      m.position.set(x, -dF, 0);
      tagMesh(m, 'interior', name);
      this.add(m);
      return m;
    };

    const cyl = (a: THREE.Vector3, b: THREE.Vector3, r: number, name: string, mat: THREE.Material = mats.metalPolished, seg = 10) => {
      const m = cylinderBetween(a, b, r, seg);
      m.material = mat;
      tagMesh(m, 'interior', name);
      this.add(m);
      return m;
    };

    // =====================================================================
    // SOLE — continuous raised cabin floor following the hull
    // =====================================================================
    const soleGroup = new THREE.Group();
    tag(soleGroup, 'interior', 'boat_interior_sole');
    {
      const x0 = -4.85;
      const x1 = Math.min(5.12, fwdLimit(SOLE_TOP - 0.06, 0.3));
      const star: Array<[number, number]> = [];
      const port: Array<[number, number]> = [];
      for (let x = x0; x <= x1 + 0.001; x = x < x1 && x + 0.42 > x1 ? x1 : x + 0.42) {
        const w = wAt(x, SOLE_TOP - 0.06) * 0.98;
        star.push([x, w]);
        port.push([x, -w]);
      }
      plate([...star, ...port.reverse()], SOLE_TOP, 0.06, mats.interiorSole, 'boat_interior_sole_planks', soleGroup);
      // Bilge / floorboard access hatch in the saloon sole.
      plate([[-0.15, -0.22], [0.45, -0.22], [0.45, 0.22], [-0.15, 0.22]], SOLE_TOP + 0.005, 0.02, mats.rubber, 'boat_interior_bilge_hatch', soleGroup);
      this.add(soleGroup);
    }

    // =====================================================================
    // AFT CABIN — quarter double berth under the cockpit
    // =====================================================================
    const aft = new THREE.Group();
    tag(aft, 'interior', 'boat_interior_aft_cabin');
    {
      // Quarter berth sits UNDER the recessed cockpit sole (which forms its
      // overhead): mattress top 0.6 m below it, base on the canoe body. The base
      // stops at the width the hull has at its underside.
      const cockpitSole = p.deckEdgeY(0.1) - COCKPIT.depth - dF;
      const hullBot = p.bottomY(p.tFromX(-4.15 * sx)) - dF;
      const baseTop = Math.max(cockpitSole - 0.7, hullBot + 0.3);
      const baseBot = baseTop - 0.12;
      const xs = [-5.1, -4.75, -4.45, -4.15];
      const edge = (x: number) => Math.min(1.28, wAt(x, baseBot) * 0.95);
      const star = xs.map((x): [number, number] => [x, edge(x)]);
      const port = xs.map((x): [number, number] => [x, -edge(x)]);
      const poly = [star[0], ...star.slice(1), port[port.length - 1], ...port.slice(0, -1).reverse()];
      plate(poly, baseTop, baseTop - baseBot, mats.bulkhead, 'boat_interior_aft_berth_base', aft);
      const cushionPoly = poly.map(([x, z]): [number, number] => [x, z * 0.93]);
      plate(cushionPoly, baseTop + 0.1, 0.1, mats.fabricInterior, 'boat_interior_aft_berth_mattress', aft);
      box(0.12, 0.14, 0.5, -4.98, baseTop + 0.17, -0.42, mats.fabricInterior, 'boat_interior_aft_pillow_port', aft);
      box(0.12, 0.14, 0.5, -4.98, baseTop + 0.17, 0.42, mats.fabricInterior, 'boat_interior_aft_pillow_starboard', aft);
      // Hanging locker against the starboard quarter, forward of the berth.
      box(0.36, 0.5, 0.36, -3.85, baseTop + 0.13, 0.95, mats.bulkhead, 'boat_interior_aft_locker', aft);
      this.add(aft);
    }

    // Aft bulkhead: companionway opening on the centerline + aft-cabin door to port.
    panel(-3.45, [
      { z0: -0.34, z1: 0.34, y0: SOLE_TOP + 0.004, y1: doorTop(-3.45) },
      { z0: -1.04, z1: -0.52, y0: SOLE_TOP + 0.004, y1: doorTop(-3.45) },
    ], 'boat_interior_bulkhead_aft');

    // =====================================================================
    // COMPANIONWAY — steps down from the cockpit hatch
    // =====================================================================
    const comp = new THREE.Group();
    tag(comp, 'interior', 'boat_interior_companionway');
    {
      // Four even risers from the cabin sole up to the cockpit sole.
      const sill = p.deckEdgeY(COCKPIT.t1) - COCKPIT.depth - dF;
      const rise = (sill - SOLE_TOP) / 4;
      for (let i = 0; i < 4; i++) {
        const top = sill - i * rise;
        box(0.27, 0.1, 0.62, -3.42 + i * 0.26, top - 0.05, 0, mats.interiorWood, `boat_interior_step_${i + 1}`, comp);
      }
      const midY = (sill + SOLE_TOP) / 2;
      box(1.0, 0.16, 0.05, -3.02, midY, 0.33, mats.bulkhead, 'boat_interior_companion_stringer_starboard', comp);
      box(1.0, 0.16, 0.05, -3.02, midY, -0.33, mats.bulkhead, 'boat_interior_companion_stringer_port', comp);
      // Mast compression post: sole -> foredeck underside at the mast step.
      const underDeck = p.deckPoint(cfg.mastStation, 0).y - 0.03 - dF;
      const mastXf = p.x(cfg.mastStation) / sx; // under the mast step, in the frame
      cyl(new THREE.Vector3(mastXf, SOLE_TOP, 0), new THREE.Vector3(mastXf, underDeck, 0), 0.045, 'boat_interior_compression_post', mats.metalDark, 12);
      this.add(comp);
    }

    // =====================================================================
    // GALLEY — starboard, L-shaped galley unit
    // =====================================================================
    const galley = new THREE.Group();
    tag(galley, 'interior', 'boat_interior_galley');
    {
      // Base units + counter top
      box(1.32, 0.9, 0.86, -2.6, SOLE_TOP + 0.45, 0.99, mats.bulkhead, 'boat_interior_galley_base', galley);
      plate([[-3.32, 0.52], [-1.86, 0.52], [-1.86, 1.46], [-3.32, 1.46]], 0.62, 0.05, mats.interiorWood, 'boat_interior_galley_counter', galley);
      // Sink (polished rim + dark basin)
      box(0.38, 0.02, 0.32, -3.0, 0.65, 1.0, mats.metalPolished, 'boat_interior_sink_rim', galley);
      box(0.3, 0.04, 0.25, -3.0, 0.63, 1.0, mats.rubber, 'boat_interior_sink_basin', galley);
      cyl(new THREE.Vector3(-3.0, 0.65, 1.18), new THREE.Vector3(-3.0, 0.82, 1.18), 0.014, 'boat_interior_faucet_post', mats.metalPolished, 8, );
      cyl(new THREE.Vector3(-3.0, 0.82, 1.18), new THREE.Vector3(-3.0, 0.8, 1.04), 0.012, 'boat_interior_faucet_spout', mats.metalPolished, 8);
      // Two-burner hob
      box(0.36, 0.02, 0.36, -2.32, 0.645, 0.99, mats.rubber, 'boat_interior_stove_hob', galley);
      for (const [dx, dz] of [[-0.08, -0.08], [0.08, 0.08]]) {
        const burner = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.012, 18), mats.metalDark);
        burner.position.set(-2.32 + dx, 0.66, 0.99 + dz);
        tagMesh(burner, 'interior', 'boat_interior_stove_burner');
        galley.add(burner);
      }
      // Fridge front (inboard face) with handle
      box(0.52, 0.42, 0.03, -2.62, 0.38, 0.54, mats.interiorWood, 'boat_interior_fridge_door', galley);
      box(0.3, 0.03, 0.03, -2.62, 0.48, 0.5, mats.metalPolished, 'boat_interior_fridge_handle', galley);
      // Outboard fiddles / storage
      box(1.2, 0.04, 0.05, -2.6, 0.7, 1.42, mats.interiorWood, 'boat_interior_galley_fiddle', galley);
      this.add(galley);
    }

    // =====================================================================
    // NAV STATION — port chart table & instruments
    // =====================================================================
    const nav = new THREE.Group();
    tag(nav, 'interior', 'boat_interior_nav_station');
    {
      box(0.86, 0.71, 0.5, -2.82, SOLE_TOP + 0.355, -1.18, mats.bulkhead, 'boat_interior_nav_desk_base', nav);
      plate([[-3.28, -1.42], [-2.36, -1.42], [-2.36, -0.92], [-3.28, -0.92]], 0.47, 0.04, mats.interiorWood, 'boat_interior_nav_chart_table', nav);
      box(0.42, 0.1, 0.42, -2.5, 0.13, -0.55, mats.fabricInterior, 'boat_interior_nav_seat', nav);
      box(0.42, 0.42, 0.03, -2.86, 0.7, -0.92, mats.metalDark, 'boat_interior_nav_panel', nav);
      box(0.3, 0.18, 0.015, -2.86, 0.75, -0.9, mats.screen, 'boat_interior_nav_screen', nav);
      box(0.18, 0.05, 0.015, -2.86, 0.59, -0.9, mats.rubber, 'boat_interior_nav_switchpanel', nav);
      this.add(nav);
    }

    // =====================================================================
    // SALOON — twin settees, drop-leaf table, backrests, lee cloths
    // =====================================================================
    const saloon = new THREE.Group();
    tag(saloon, 'interior', 'boat_interior_saloon');
    {
      const xs = [-1.7, -1.2, -0.7, -0.2, 0.1];
      const edge = (x: number) => Math.max(0.72, Math.min(1.32, wAt(x, 0.1) - 0.18));
      const star: Array<[number, number]> = [];
      const port: Array<[number, number]> = [];
      for (const x of xs) {
        star.push([x, edge(x)]);
        port.push([x, -edge(x)]);
      }
      const poly = [...star, ...port.reverse()];
      // Seat bases double as pilot berths.
      plate(poly, 0.1, 0.38, mats.bulkhead, 'boat_interior_settee_base', saloon);
      // Cushions: tapered strips hugging the hull, center walkway left open.
      const outerS = xs.map((x): [number, number] => [x, edge(x) - 0.04]);
      const innerS = xs.map((x): [number, number] => [x, 0.5]).reverse();
      const outerP = xs.map((x): [number, number] => [x, -(edge(x) - 0.04)]);
      const innerP = xs.map((x): [number, number] => [x, -0.5]).reverse();
      plate([...outerS, ...innerS], 0.17, 0.09, mats.fabricInterior, 'boat_interior_settee_cushion_starboard', saloon);
      plate([...outerP, ...innerP], 0.17, 0.09, mats.fabricInterior, 'boat_interior_settee_cushion_port', saloon);
      // Backrest cushions along the hull sides (within coachroof length).
      for (const side of [-1, 1] as const) {
        const back = box(1.7, 0.4, 0.09, -0.7, 0.46, side * 1.2, mats.fabricAccent, `boat_interior_settee_backrest_${side < 0 ? 'port' : 'starboard'}`, saloon);
        back.rotation.x = side * 0.12;
        // Stowage lockers under the side deck
        box(1.7, 0.34, 0.28, -0.7, 0.16, side * 1.16, mats.interiorWood, `boat_interior_settee_locker_${side < 0 ? 'port' : 'starboard'}`, saloon);
      }
      // Drop-leaf saloon table around the compression post
      plate([[-0.5, -0.32], [0.3, -0.32], [0.3, 0.32], [-0.5, 0.32]], 0.44, 0.05, mats.interiorWood, 'boat_interior_saloon_table', saloon);
      cyl(new THREE.Vector3(-0.18, SOLE_TOP, 0), new THREE.Vector3(-0.18, 0.42, 0), 0.04, 'boat_interior_table_leg', mats.metalPolished, 10);
      this.add(saloon);
    }

    // =====================================================================
    // HEAD + HANGING LOCKER + forward bulkheads
    // =====================================================================
    const head = new THREE.Group();
    tag(head, 'interior', 'boat_interior_head');
    {
      // Transverse bulkheads (door to head on the aft panel, port side;
      // door to the forward cabin on the forward panel, starboard side).
      panel(1.4, [{ z0: -0.98, z1: -0.52, y0: SOLE_TOP + 0.004, y1: doorTop(1.4) }], 'boat_interior_bulkhead_head_aft');
      panel(2.75, [{ z0: 0.44, z1: 0.88, y0: SOLE_TOP + 0.004, y1: doorTop(2.75) }], 'boat_interior_bulkhead_forward');
      // Longitudinal partition: head to port, corridor / hanging locker starboard.
      box(1.35, 1.1, 0.04, 2.07, SOLE_TOP + 0.55, 0.02, mats.bulkhead, 'boat_interior_head_partition', head);

      // Marine toilet: pedestal + bowl + lid
      box(0.42, 0.3, 0.34, 2.2, -0.13, -0.66, mats.ceramic, 'boat_interior_toilet_pedestal', head);
      const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.15, 0.1, 20), mats.ceramic);
      bowl.position.set(2.2, 0.06, -0.66);
      tagMesh(bowl, 'interior', 'boat_interior_toilet_bowl');
      head.add(bowl);
      box(0.34, 0.025, 0.3, 2.2, 0.13, -0.66, mats.ceramic, 'boat_interior_toilet_seat', head);
      box(0.12, 0.12, 0.1, 2.0, 0.0, -0.66, mats.bulkhead, 'boat_interior_toilet_pump', head);
      // Vanity with basin (tucked against the port hull side)
      box(0.46, 0.76, 0.36, 1.7, SOLE_TOP + 0.38, -0.92, mats.bulkhead, 'boat_interior_head_vanity', head);
      plate([[1.48, -1.14], [1.92, -1.14], [1.92, -0.72], [1.48, -0.72]], 0.52, 0.04, mats.interiorWood, 'boat_interior_head_counter', head);
      box(0.24, 0.03, 0.2, 1.7, 0.55, -0.93, mats.metalPolished, 'boat_interior_head_basin', head);
      cyl(new THREE.Vector3(1.7, 0.56, -0.8), new THREE.Vector3(1.7, 0.7, -0.8), 0.012, 'boat_interior_head_tap', mats.metalPolished, 8);
      // Hanging locker (starboard of corridor)
      box(1.0, 1.1, 0.46, 2.08, SOLE_TOP + 0.55, 0.76, mats.bulkhead, 'boat_interior_hanging_locker', head);
      box(0.9, 0.98, 0.02, 2.08, SOLE_TOP + 0.56, 0.52, mats.interiorWood, 'boat_interior_hanging_locker_door', head);
      cyl(new THREE.Vector3(1.74, 0.2, 0.5), new THREE.Vector3(1.74, 0.44, 0.5), 0.012, 'boat_interior_hanging_locker_handle', mats.metalPolished, 8);
      this.add(head);
    }

    // =====================================================================
    // FORWARD CABIN — V-berth, pillows, shelves, forepeak
    // =====================================================================
    const fwd = new THREE.Group();
    tag(fwd, 'interior', 'boat_interior_forward_cabin');
    {
      // The V-berth follows the shell at its underside (the narrowest level of
      // the prism) and ends where the stem closes in.
      // Raised V-berth (top 0.6 m above the sole) on a 0.2 m base: the forefoot
      // rises steeply, so a lower berth would end well short of 2 m.
      const vTop = SOLE_TOP + 0.6;
      const vBot = vTop - 0.2;
      const vEnd = fwdLimit(vBot, 0.08);
      const vxs = [0, 0.45, 0.75, 1].map((k) => 2.9 + (vEnd - 0.1 - 2.9) * k);
      const vW = (x: number) => Math.min(0.92, wAt(x, vBot) * 0.95);
      const basePoly: Array<[number, number]> = [
        ...vxs.map((x): [number, number] => [x, vW(x)]),
        [vEnd, 0.02],
        ...vxs.slice().reverse().map((x): [number, number] => [x, -vW(x)]),
      ];
      plate(basePoly, vTop, vTop - vBot, mats.bulkhead, 'boat_interior_vberth_base', fwd);
      const cushPoly = basePoly.map(([x, z]): [number, number] => [x, z * 0.94]);
      plate(cushPoly, vTop + 0.12, 0.1, mats.fabricInterior, 'boat_interior_vberth_mattress', fwd);
      // Center split seam between the two V cushions
      box(vEnd - 3.0, 0.012, 0.018, (vEnd + 3.0) / 2, vTop + 0.18, 0, mats.fabricAccent, 'boat_interior_vberth_seam', fwd);
      // Pillows aft
      box(0.12, 0.26, 0.5, 3.05, vTop + 0.28, -0.5, mats.fabricInterior, 'boat_interior_vberth_pillow_port', fwd);
      box(0.12, 0.26, 0.5, 3.05, vTop + 0.28, 0.5, mats.fabricInterior, 'boat_interior_vberth_pillow_starboard', fwd);
      // Side shelves with fiddles, just under the foredeck (they follow the sheer).
      const shelfY = 0.32 + dR - dF;
      for (const side of [-1, 1] as const) {
        box(0.56, 0.05, 0.22, 3.35, shelfY, side * 0.78, mats.interiorWood, `boat_interior_fwd_shelf_${side < 0 ? 'port' : 'starboard'}`, fwd);
        box(0.56, 0.04, 0.03, 3.35, shelfY + 0.06, side * 0.88, mats.interiorWood, `boat_interior_fwd_shelf_fiddle_${side < 0 ? 'port' : 'starboard'}`, fwd);
      }
      // Chain-locker / forepeak collision bulkhead
      {
        const xB = vEnd + 0.05;
        const outline = outlineAt(xB, 0.7);
        const m = new THREE.Mesh(panelFromSection(outline, 0.05), mats.bulkhead);
        m.position.set(xB, -dF, 0);
        tagMesh(m, 'interior', 'boat_interior_forepeak_bulkhead');
        fwd.add(m);
      }
      this.add(fwd);
    }

    // =====================================================================
    // OVERHEAD — grab rails, light lenses, warm cabin lights
    // =====================================================================
    const lights = new THREE.Group();
    tag(lights, 'interior', 'boat_interior_lighting');
    {
      // Overhead grab rails under the coachroof (saloon length only)
      for (const side of [-1, 1] as const) {
        const z = side * 0.34;
        const railPts = [
          new THREE.Vector3(-1.3, 0.96, z),
          new THREE.Vector3(-0.75, 0.99, z),
          new THREE.Vector3(-0.2, 0.96, z),
        ];
        const rail = new THREE.Mesh(makeTube(railPts, 0.018, 16, 6), mats.metalPolished);
        tagMesh(rail, 'interior', `boat_interior_grabrail_${side < 0 ? 'port' : 'starboard'}`);
        lights.add(rail);
        for (const x of [-1.2, -0.75, -0.3]) {
          cyl(new THREE.Vector3(x, 0.98, z), new THREE.Vector3(x, 1.1, z), 0.01, `boat_interior_grabrail_hanger_${side < 0 ? 'port' : 'starboard'}`, mats.metalPolished, 6);
        }
      }
      // Ceiling light lenses + matching warm point lights, one per space.
      // Tuple: x, point-light height, intensity, distance, lens height (follows each deck).
      const fixtures: Array<[number, number, number, number, number]> = [
        [-0.4, 0.7, 7, 5.2, 1.02],   // saloon (under coachroof)
        [-2.7, 0.7, 3.2, 3, 0.92],   // galley / companion
        [4.0, 0.5, 3.5, 3.2, 0.6],   // forward V-berth
        [-4.7, -0.45, 2.4, 2.6, -0.32],// aft quarter berth (under cockpit sole)
      ];
      for (const [x, y, intensity, dist, lensY] of fixtures) {
        const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.025, 18), mats.lightLens);
        lens.position.set(x, lensY, 0);
        tagMesh(lens, 'interior', 'boat_interior_ceiling_light');
        lights.add(lens);
        const point = new THREE.PointLight(0xffe3bd, intensity, dist, 1.6);
        point.position.set(x, y, 0);
        point.castShadow = false;
        lights.add(point);
      }
      // Lenses and rails hang from the coachroof / decks, which follow the sheer.
      lights.position.y = dR - dF;
      this.add(lights);
    }

    tag(this, 'interior', 'boat_interior');
  }
}
