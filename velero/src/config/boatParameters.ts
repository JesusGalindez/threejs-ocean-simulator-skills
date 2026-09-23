/**
 * Centralized parametric configuration for the semantic sailboat asset.
 * 1 Three.js unit = 1 meter.
 *
 * Vertical datum: y = 0 is the DESIGN WATERLINE (DWL). The boat's origin sits
 * on the waterline at midships, so placing it on a sea surface is
 * `boat.position.y = waterHeight`.
 *
 * Every component of the boat is derived from these parameters.
 * Modify values here (or pass a partial config to `new Sailboat(config)`)
 * and the whole vessel regenerates consistently.
 */

export type DetailLevel = 0 | 1 | 2 | 3;

export interface SailboatConfig {
  /** Length overall (m) */
  length: number;
  /** Beam / maximum width (m) */
  beam: number;
  /** Hull body depth at midships, sheer to canoe-body bottom (m) */
  hullHeight: number;
  /** Freeboard at midships, waterline to sheer (m) */
  freeboard: number;
  /** Draft including keel: waterline to bottom of the bulb (m) */
  draft: number;
  /** Mast height above deck (m) */
  mastHeight: number;
  /** Boom length (m) */
  boomLength: number;

  /** Longitudinal position of the mast, normalized 0 (stern) .. 1 (bow) */
  mastStation: number;
  /** Boom height above local deck (m) */
  boomHeightAboveDeck: number;

  hullColor: string;
  deckColor: string;
  sailOpacity: number;

  /** 0 = proxy, 1 = low, 2 = medium, 3 = high */
  detailLevel: DetailLevel;
}

/**
 * Reference design the fixed-size layout (interior, fittings, rig anchor
 * points) was drawn for. Other lengths/beams stretch that layout by
 * length / REF_LENGTH fore-and-aft and beam / REF_BEAM athwartships.
 */
export const REF_LENGTH = 12.0;
export const REF_BEAM = 3.7;

export const boatConfig: SailboatConfig = {
  length: 12.0,
  beam: 3.7,
  hullHeight: 2.1,
  // With hullHeight 2.1 this floats the hull at ~10.4 t (canoe body 0.6 m):
  // a typical 12 m cruiser. Lower freeboard = deeper, heavier boat.
  freeboard: 1.5,
  draft: 2.0,
  mastHeight: 17.0,
  boomLength: 5.0,

  mastStation: 0.52,
  boomHeightAboveDeck: 1.72,

  hullColor: '#f3f0e8',
  deckColor: '#b88752',
  sailOpacity: 0.86,

  detailLevel: 2,
};

export interface DetailSettings {
  stations: number;
  sidePts: number;
  deckX: number;
  sailU: number;
  sailV: number;
  tubeSegments: number;
  cableRadial: number;
  railSpacing: number;
  hardware: boolean;
}

/** Geometry density presets per detail level (LOD strategy). */
export const DETAIL: Record<DetailLevel, DetailSettings> = {
  0: { stations: 16, sidePts: 8, deckX: 22, sailU: 10, sailV: 12, tubeSegments: 6, cableRadial: 4, railSpacing: 1.7, hardware: false },
  1: { stations: 24, sidePts: 10, deckX: 34, sailU: 14, sailV: 18, tubeSegments: 10, cableRadial: 5, railSpacing: 1.35, hardware: true },
  2: { stations: 36, sidePts: 14, deckX: 52, sailU: 22, sailV: 32, tubeSegments: 14, cableRadial: 6, railSpacing: 1.02, hardware: true },
  3: { stations: 52, sidePts: 20, deckX: 72, sailU: 34, sailV: 46, tubeSegments: 22, cableRadial: 8, railSpacing: 0.82, hardware: true },
};

/** Coordinate system: +X = bow, -X = stern, +Y = up, +Z = starboard. */
export const AXES = {
  bow: +1,
  stern: -1,
  up: +1,
} as const;
