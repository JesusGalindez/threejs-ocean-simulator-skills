/**
 * hullProfile — the parametric "lines plan" of the yacht.
 *
 * Longitudinal parameter `t` runs 0 (stern / transom) -> 1 (bow tip).
 * Stations are lofted from these functions, so hull, deck, cabin and
 * equipment all share one coherent mathematical definition.
 *
 * Coordinate system: +X bow, +Y up, +Z starboard. 1 unit = 1 m.
 */
import * as THREE from 'three';
import { REF_BEAM, REF_LENGTH, type SailboatConfig } from '../config/boatParameters';

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
export const smoothstep = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const lerp = THREE.MathUtils.lerp;

export class HullProfile {
  readonly cfg: SailboatConfig;
  readonly L: number;
  readonly B: number;
  /** Stretch of the reference layout fore-and-aft (length / 12 m). */
  readonly sx: number;
  /** Stretch of the reference layout athwartships (beam / 3.7 m). */
  readonly sz: number;

  constructor(cfg: SailboatConfig) {
    this.cfg = cfg;
    this.L = cfg.length;
    this.B = cfg.beam;
    this.sx = cfg.length / REF_LENGTH;
    this.sz = cfg.beam / REF_BEAM;
  }

  /** station t -> world X */
  x(t: number): number {
    return -this.L / 2 + t * this.L;
  }

  /** world X -> station t */
  tFromX(x: number): number {
    return clamp01((x + this.L / 2) / this.L);
  }

  /** Half beam of the hull body at station t (m). */
  halfBeam(t: number): number {
    const hb = this.B / 2;
    let f: number;
    if (t < 0.12) {
      // Transom keeps most of the beam (modern wide-stern cruiser).
      f = 0.9 + 0.1 * smoothstep(0, 0.12, t);
    } else if (t < 0.5) {
      f = 1.0 - 0.02 * ((t - 0.12) / 0.38);
    } else {
      // Fine entry forward.
      const u = clamp01((t - 0.5) / 0.5);
      f = Math.pow(1 - u, 0.72);
    }
    // Rake the very tip slightly so it never collapses abruptly.
    return hb * Math.max(f, t >= 1 ? 0.001 : 0);
  }

  /** Sheer reference: deckEdgeY(0.5) equals cfg.freeboard exactly. */
  private get sheerBase(): number {
    return this.cfg.freeboard - 0.03;
  }

  /**
   * Height of the deck edge (sheer line) at station t, above the design
   * waterline (y = 0). Midships it is the freeboard.
   */
  deckEdgeY(t: number): number {
    const bowRise = 0.62 * Math.pow(smoothstep(0.7, 1, t), 1.7);
    const sternDrop = -0.1 * (1 - smoothstep(0, 0.14, t));
    const gentleSheer = 0.05 * Math.sin(Math.PI * t) - 0.02;
    return this.sheerBase + bowRise + sternDrop + gentleSheer;
  }

  /**
   * Height of the hull centerline bottom at station t. Midships the hull is
   * exactly cfg.hullHeight deep; the forefoot rises to the sheer and the
   * transom sits just below the waterline (a slightly immersed transom).
   */
  bottomY(t: number): number {
    const mid = this.cfg.freeboard - this.cfg.hullHeight;
    const transom = Math.max(mid + 0.1, -0.1);
    const bow = smoothstep(0.6, 1, t);
    const stern = 1 - smoothstep(0, 0.2, t);
    let y = mid;
    y += (this.sheerBase - mid) * bow * bow;  // stem rises
    y += (transom - mid) * stern * stern;     // transom rises
    return y;
  }

  /** Rake offset (along X) of a section point by its height fraction. */
  rakeX(t: number, heightFrac: number): number {
    const bow = smoothstep(0.78, 1, t);
    const stern = 1 - smoothstep(0, 0.1, t);
    return 0.95 * bow * Math.pow(heightFrac, 1.15) - 0.28 * stern * heightFrac;
  }

  /** Deck surface point. q: -1 (port) .. +1 (starboard). */
  deckPoint(t: number, q: number, inset = 1.0): THREE.Vector3 {
    const b = this.halfBeam(t) * inset;
    const edge = this.deckEdgeY(t);
    const crown = 0.085 * (1 - q * q) * (1 - 0.35 * smoothstep(0.85, 1, t));
    const x = this.x(t) + this.rakeX(t, 1) * 0.9;
    return new THREE.Vector3(x, edge + 0.012 + crown, q * b);
  }

  /** Interior half-width at station t and world height y, derived from the shell section. */
  innerHalfWidth(t: number, y: number): number {
    return Math.max(0.2, this.halfWidthAt(t, y) - 0.04);
  }

  /**
   * Closed bulkhead outline in (z, y) at station t, from the interior floor
   * `yFloor` up under the cambered deck. Used to cut real transverse panels.
   */
  bulkheadOutline(t: number, yFloor: number, inset = 0.94): Array<[number, number]> {
    // Never below the canoe body: forward and aft the hull bottom rises.
    yFloor = Math.max(yFloor, this.bottomY(t) + 0.06);
    const wF = this.innerHalfWidth(t, yFloor) * inset;
    const pts: Array<[number, number]> = [[-wF, yFloor]];
    for (let k = 0; k <= 14; k++) {
      const q = -0.98 + (1.96 * k) / 14;
      const d = this.deckPoint(t, q, inset);
      pts.push([d.z, d.y - 0.07]);
    }
    pts.push([wF, yFloor]);
    return pts;
  }

  /**
   * Section exponent: superellipse n. Full, round-bilged U aft (n ~ 2.6),
   * easing to a finer V entry forward (n ~ 1.5).
   */
  sectionN(t: number): number {
    return 2.6 - 1.1 * smoothstep(0.55, 1, t);
  }

  /** Outer half-width of the shell at station t and world height y (no rake). */
  halfWidthAt(t: number, y: number): number {
    const top = this.deckEdgeY(t);
    const bot = this.bottomY(t);
    if (y <= bot) return 0;
    const h = Math.min(1, (y - bot) / Math.max(0.001, top - bot));
    const n = this.sectionN(t);
    return this.halfBeam(t) * Math.pow(1 - Math.pow(1 - h, n), 1 / n);
  }

  /**
   * Open cross-section at station t: port gunwale -> keel -> starboard gunwale.
   * The deck closes the top, so the shell stays open and the interior is
   * visible when the deck is hidden (cutaway view).
   */
  section(t: number, sidePts: number): THREE.Vector3[] {
    const b = this.halfBeam(t);
    const top = this.deckEdgeY(t);
    const bot = this.bottomY(t);
    const m = sidePts;
    const pts: THREE.Vector3[] = [];
    const n = this.sectionN(t);

    const shape = (u: number) => {
      // u: 0 gunwale -> 1 centerline bottom. Superellipse
      // (|z|/b)^n + ((top - y)/(top - bot))^n = 1: vertical topsides at the
      // sheer, round bilge, fairly flat bottom aft.
      const theta = u * Math.PI * 0.5;
      const z = -b * Math.pow(Math.cos(theta), 2 / n);
      const y = bot + (top - bot) * (1 - Math.pow(Math.sin(theta), 2 / n));
      return { z, y };
    };

    // Port side: gunwale -> keel centerline
    for (let k = 0; k <= m; k++) {
      const u = k / m;
      const { z, y } = shape(u);
      const hf = (y - bot) / Math.max(0.001, top - bot);
      pts.push(new THREE.Vector3(this.x(t) + this.rakeX(t, hf), y, z));
    }
    // Starboard side: keel centerline -> gunwale
    for (let k = m - 1; k >= 0; k--) {
      const u = k / m;
      const s = shape(u);
      const y = s.y;
      const hf = (y - bot) / Math.max(0.001, top - bot);
      pts.push(new THREE.Vector3(this.x(t) + this.rakeX(t, hf), y, -s.z));
    }
    return pts;
  }
}
