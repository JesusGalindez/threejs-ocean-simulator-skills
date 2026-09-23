/**
 * geometry.ts — reusable procedural geometry factories.
 *
 * Everything is indexed BufferGeometry built from explicit stations,
 * which keeps the asset lightweight and friendly to later ML/AI
 * segmentation (regular topology, semantic node names).
 */
import * as THREE from 'three';

/** Attach the semantic metadata required for future AI tooling. */
export function tag(
  obj: THREE.Object3D,
  component: string,
  name?: string,
  extra: Record<string, unknown> = {}
): THREE.Object3D {
  obj.name = name ?? `boat_${component}`;
  obj.userData = {
    type: 'boat_component',
    component,
    semanticClass: component,
    editable: true,
    ...extra,
  };
  return obj;
}

export function tagMesh(mesh: THREE.Mesh, component: string, name?: string): THREE.Mesh {
  tag(mesh, component, name);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Loft a sequence of closed section loops into a single indexed surface.
 * Every loop must contain the same number of points in the same order.
 * Loops are ordered along the loft direction; start/end may be capped.
 * With `closed: false` the loops are open polylines (no face between the last
 * and first point); caps still close them.
 */
export function loftSections(
  sections: THREE.Vector3[][],
  opts: { capStart?: boolean; capEnd?: boolean; closed?: boolean; uvV?: number } = {}
): THREE.BufferGeometry {
  const { capStart = true, capEnd = true, closed = true } = opts;
  const N = sections.length;
  const P = sections[0].length;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i < N; i++) {
    for (let j = 0; j < P; j++) {
      const v = sections[i][j];
      positions.push(v.x, v.y, v.z);
      uvs.push(i / (N - 1), j / (P - 1));
    }
  }

  // Winding chosen so normals point OUTWARD on a closed solid lofted along +X
  // (verified by right-hand rule against the port/starboard shell and deck crown).
  for (let i = 0; i < N - 1; i++) {
    for (let j = 0; j < (closed ? P : P - 1); j++) {
      const a = i * P + j;
      const b = i * P + ((j + 1) % P);
      const c = (i + 1) * P + ((j + 1) % P);
      const d = (i + 1) * P + j;
      indices.push(a, d, b, b, d, c);
    }
  }

  const cap = (sectionIndex: number, front: boolean) => {
    const base = sectionIndex * P;
    const center = new THREE.Vector3();
    for (let j = 0; j < P; j++) center.add(sections[sectionIndex][j]);
    center.multiplyScalar(1 / P);
    const ci = positions.length / 3;
    positions.push(center.x, center.y, center.z);
    uvs.push(0.5, 0.5);
    for (let j = 0; j < P; j++) {
      const a = base + j;
      const b = base + ((j + 1) % P);
      // Outward-facing caps for a solid lofted along +X.
      if (front) indices.push(ci, a, b); // stern: normal -X
      else indices.push(ci, b, a);       // bow:   normal +X
    }
  };
  if (capStart) cap(0, true);
  if (capEnd) cap(N - 1, false);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

/** Tube following an array of points (2 points = straight tensioned cable). */
export function makeTube(
  points: THREE.Vector3[] | THREE.Curve<THREE.Vector3>,
  radius: number,
  tubularSegments = 16,
  radialSegments = 6
): THREE.TubeGeometry {
  const curve = Array.isArray(points)
    ? points.length === 2
      ? new THREE.LineCurve3(points[0], points[1])
      : new THREE.CatmullRomCurve3(points)
    : points;
  const seg = Array.isArray(points) ? Math.max(tubularSegments, points.length - 1) : tubularSegments;
  return new THREE.TubeGeometry(curve, seg, radius, radialSegments, false);
}

/**
 * Ribbon (strip) between two parallel polylines (top & bottom edges),
 * used for glazing bands, boot stripes and inset trims.
 */
export function makeRibbon(
  top: THREE.Vector3[],
  bottom: THREE.Vector3[],
  flip = false
): THREE.BufferGeometry {
  const N = top.length;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  for (let i = 0; i < N; i++) {
    positions.push(top[i].x, top[i].y, top[i].z);
    positions.push(bottom[i].x, bottom[i].y, bottom[i].z);
    uvs.push(i / (N - 1), 1, i / (N - 1), 0);
  }
  for (let i = 0; i < N - 1; i++) {
    const a = i * 2;
    const b = i * 2 + 1;
    const c = i * 2 + 3;
    const d = i * 2 + 2;
    if (!flip) indices.push(a, b, d, b, c, d);
    else indices.push(a, d, b, b, d, c);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Grid surface y = f(u, v); holes are described by skip predicates on cell centers. */
export function makeGridSurface(
  u0: number,
  u1: number,
  nu: number,
  v0: number,
  v1: number,
  nv: number,
  fn: (u: number, v: number) => THREE.Vector3,
  skip?: (u: number, v: number) => boolean
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const idx = (i: number, j: number) => i * (nv + 1) + j;
  for (let i = 0; i <= nu; i++) {
    const u = lerpVal(u0, u1, i / nu);
    for (let j = 0; j <= nv; j++) {
      const v = lerpVal(v0, v1, j / nv);
      const p = fn(u, v);
      positions.push(p.x, p.y, p.z);
      uvs.push(i / nu, j / nv);
    }
  }
  for (let i = 0; i < nu; i++) {
    for (let j = 0; j < nv; j++) {
      const uc = lerpVal(u0, u1, (i + 0.5) / nu);
      const vc = lerpVal(v0, v1, (j + 0.5) / nv);
      if (skip && skip(uc, vc)) continue;
      const a = idx(i, j);
      const b = idx(i + 1, j);
      const c = idx(i + 1, j + 1);
      const d = idx(i, j + 1);
      indices.push(a, d, b, b, d, c);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function lerpVal(a: number, b: number, t: number) {
  return a + (b - a) * t;
}

/**
 * Symmetric NACA-style foil section, returned as a clean CLOSED loop:
 * leading edge → upper (starboard, +z) surface → sharp trailing edge →
 * lower (port, -z) surface → back to the leading edge. Perfectly symmetric
 * about z = 0, so keel and rudder come out exactly centered.
 */
export function foilSection(chord: number, thickness: number, segments = 14): THREE.Vector3[] {
  const half = (f: number) => {
    // NACA 4-digit thickness distribution, normalized so max half-thickness = thickness/2.
    const poly =
      0.2969 * Math.sqrt(Math.max(f, 0)) -
      0.126 * f -
      0.3516 * f * f +
      0.2843 * f * f * f -
      0.1015 * f * f * f * f;
    return (thickness / 2) * (poly / 0.12);
  };
  const pts: THREE.Vector3[] = [];
  // Upper / starboard surface: leading (f=0) -> trailing (f=1)
  for (let k = 0; k <= segments; k++) {
    const f = k / segments;
    pts.push(new THREE.Vector3(chord * (0.5 - f), 0, half(f)));
  }
  // Lower / port surface: just before trailing -> leading (closes the loop).
  for (let k = segments - 1; k >= 1; k--) {
    const f = k / segments;
    pts.push(new THREE.Vector3(chord * (0.5 - f), 0, -half(f)));
  }
  return pts;
}

/** Horizontal plate extruded DOWNWARD from a (x, z) footprint polygon. Top face at local y = 0. */
export function plateFromFootprint(points: Array<[number, number]>, thickness: number): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) shape.lineTo(points[i][0], points[i][1]);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false });
  // Shape plane XY -> world XZ; extrusion +z(local) -> world -Y (slab hangs under top face).
  geo.rotateX(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

export interface PanelHole {
  z0: number; z1: number; y0: number; y1: number;
}

/**
 * Vertical transverse panel (bulkhead) extruded along world X.
 * `outline` is a closed polygon in (z, y); holes are rectangular door openings.
 */
export function panelFromSection(
  outline: Array<[number, number]>,
  thickness: number,
  holes: PanelHole[] = []
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(outline[0][0], outline[0][1]);
  for (let i = 1; i < outline.length; i++) shape.lineTo(outline[i][0], outline[i][1]);
  shape.closePath();
  for (const h of holes) {
    const path = new THREE.Path();
    path.moveTo(h.z0, h.y0);
    path.lineTo(h.z1, h.y0);
    path.lineTo(h.z1, h.y1);
    path.lineTo(h.z0, h.y1);
    path.closePath();
    shape.holes.push(path);
  }
  const geo = new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false });
  geo.translate(0, 0, -thickness / 2);
  // Shape plane (z,y) -> world (ZY) preserving port/starboard sign;
  // extrusion local Z -> world X.
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/** A straight cylinder between two points. */
export function cylinderBetween(
  a: THREE.Vector3,
  b: THREE.Vector3,
  radius: number,
  segments = 10,
  radiusTop?: number
): THREE.Mesh {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  const geo = new THREE.CylinderGeometry(radiusTop ?? radius, radius, len, segments, 1);
  const mesh = new THREE.Mesh(geo);
  mesh.position.copy(a).add(b).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}
