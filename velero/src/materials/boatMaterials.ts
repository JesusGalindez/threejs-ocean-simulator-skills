/**
 * boatMaterials — centralized PBR material library.
 * Materials are shared across components (fewer programs, faster render)
 * and deck/sail textures are generated procedurally on a canvas.
 */
import * as THREE from 'three';
import type { SailboatConfig } from '../config/boatParameters';

function makeTeakTexture(): THREE.CanvasTexture {
  const S = 512;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const ctx = c.getContext('2d')!;

  // Warm golden teak base with a soft vertical gradient (light across planks).
  const grad = ctx.createLinearGradient(0, 0, 0, S);
  grad.addColorStop(0, '#cfa066');
  grad.addColorStop(0.5, '#c2924f');
  grad.addColorStop(1, '#cf9f63');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, S, S);

  // Planks run fore-aft => caulk lines are horizontal in texture space (U = length).
  const plankW = 46;
  for (let y = 0; y < S; y += plankW) {
    ctx.fillStyle = 'rgba(60,38,18,0.55)';
    ctx.fillRect(0, y, S, 2.5);
    ctx.fillStyle = 'rgba(255,235,200,0.18)';
    ctx.fillRect(0, y + 3, S, 1);
  }

  // Staggered plank-end joints.
  let row = 0;
  for (let y = 0; y < S; y += plankW, row++) {
    const joints = [90 + ((row * 173) % 220), 300 + ((row * 97) % 160)];
    for (const jx of joints) {
      ctx.fillStyle = 'rgba(60,38,18,0.5)';
      ctx.fillRect(jx, y, 2.5, plankW);
    }
  }

  // Longitudinal grain.
  for (let i = 0; i < 900; i++) {
    const y = Math.random() * S;
    const x = Math.random() * S;
    const len = 30 + Math.random() * 140;
    const dark = Math.random() > 0.5;
    ctx.strokeStyle = dark
      ? `rgba(96,62,28,${0.05 + Math.random() * 0.1})`
      : `rgba(255,232,190,${0.04 + Math.random() * 0.08})`;
    ctx.lineWidth = 0.6 + Math.random() * 0.9;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.bezierCurveTo(x + len * 0.3, y + (Math.random() - 0.5) * 3, x + len * 0.7, y + (Math.random() - 0.5) * 3, x + len, y);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(7.5, 1.6);
  tex.anisotropy = 8;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeSailTexture(): THREE.CanvasTexture {
  const S = 512;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#f6f4ec';
  ctx.fillRect(0, 0, S, S);

  // Broad horizontal panel seams.
  for (let y = 0; y < S; y += 74) {
    ctx.fillStyle = 'rgba(120,120,110,0.28)';
    ctx.fillRect(0, y, S, 2);
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.fillRect(0, y + 2, S, 2);
    // Stitching
    ctx.fillStyle = 'rgba(110,110,100,0.18)';
    for (let x = 0; x < S; x += 18) ctx.fillRect(x, y + 6, 8, 1);
  }
  // Vertical seam, staggered per panel.
  for (let row = 0; row < S / 74; row++) {
    const x = (row % 2 === 0 ? 170 : 330) + (row * 40) % 80;
    ctx.fillStyle = 'rgba(120,120,110,0.18)';
    ctx.fillRect(x, row * 74, 1.5, 74);
  }
  // Subtle cloth weave noise.
  for (let i = 0; i < 2600; i++) {
    const v = 220 + Math.floor(Math.random() * 35);
    ctx.fillStyle = `rgba(${v},${v},${v - 8},0.12)`;
    ctx.fillRect(Math.random() * S, Math.random() * S, 1, 1);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export interface BoatMaterials {
  hull: THREE.MeshPhysicalMaterial;
  cabinWhite: THREE.MeshPhysicalMaterial;
  deckTeak: THREE.MeshPhysicalMaterial;
  deckTeakDark: THREE.MeshPhysicalMaterial;
  cushion: THREE.MeshStandardMaterial;
  glass: THREE.MeshPhysicalMaterial;
  mast: THREE.MeshStandardMaterial;
  metalDark: THREE.MeshStandardMaterial;
  metalPolished: THREE.MeshStandardMaterial;
  rigging: THREE.MeshStandardMaterial;
  rope: THREE.MeshStandardMaterial;
  rubber: THREE.MeshStandardMaterial;
  sail: THREE.MeshPhysicalMaterial;
  sailJib: THREE.MeshPhysicalMaterial;
  underwater: THREE.MeshStandardMaterial;
  stripe: THREE.MeshStandardMaterial;

  // Interior (habitable accommodation)
  interiorSole: THREE.MeshPhysicalMaterial;
  bulkhead: THREE.MeshStandardMaterial;
  interiorWood: THREE.MeshPhysicalMaterial;
  fabricInterior: THREE.MeshStandardMaterial;
  fabricAccent: THREE.MeshStandardMaterial;
  ceramic: THREE.MeshStandardMaterial;
  screen: THREE.MeshStandardMaterial;
  lightLens: THREE.MeshStandardMaterial;
}

export function createBoatMaterials(cfg: SailboatConfig): BoatMaterials {
  const teak = makeTeakTexture();
  const cloth = makeSailTexture();

  const hull = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(cfg.hullColor),
    metalness: 0.05,
    roughness: 0.26,
    clearcoat: 0.55,
    clearcoatRoughness: 0.32,
    envMapIntensity: 0.9,
    side: THREE.DoubleSide,
  });

  const cabinWhite = new THREE.MeshPhysicalMaterial({
    color: 0xf5f3ec,
    metalness: 0.05,
    roughness: 0.3,
    clearcoat: 0.5,
    clearcoatRoughness: 0.35,
    side: THREE.DoubleSide,
  });

  const deckTeak = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(cfg.deckColor),
    map: teak,
    metalness: 0.0,
    roughness: 0.52,
    clearcoat: 0.18,
    clearcoatRoughness: 0.6,
  });

  const deckTeakDark = new THREE.MeshPhysicalMaterial({
    color: 0x8d6238,
    map: teak.clone(),
    metalness: 0.0,
    roughness: 0.62,
  });
  deckTeakDark.map!.repeat.set(5, 1.4);

  const cushion = new THREE.MeshStandardMaterial({
    color: 0xd9d4c7,
    roughness: 0.85,
    metalness: 0.0,
  });

  const glass = new THREE.MeshPhysicalMaterial({
    color: 0x14202a,
    metalness: 0.2,
    roughness: 0.08,
    transparent: true,
    opacity: 0.66,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    envMapIntensity: 1.5,
    side: THREE.DoubleSide,
  });

  const mast = new THREE.MeshStandardMaterial({
    color: 0x454a51,
    metalness: 0.78,
    roughness: 0.3,
  });

  const metalDark = new THREE.MeshStandardMaterial({
    color: 0x33383e,
    metalness: 0.85,
    roughness: 0.28,
  });

  const metalPolished = new THREE.MeshStandardMaterial({
    color: 0xc7ccd0,
    metalness: 0.95,
    roughness: 0.18,
  });

  const rigging = new THREE.MeshStandardMaterial({
    color: 0x565b61,
    metalness: 0.62,
    roughness: 0.34,
  });

  const rope = new THREE.MeshStandardMaterial({
    color: 0x2b2a26,
    metalness: 0.05,
    roughness: 0.92,
  });

  const rubber = new THREE.MeshStandardMaterial({
    color: 0x1c1e20,
    metalness: 0.1,
    roughness: 0.8,
    side: THREE.DoubleSide,
  });

  const sail = new THREE.MeshPhysicalMaterial({
    color: 0xf8f6ef,
    map: cloth,
    metalness: 0.0,
    roughness: 0.72,
    sheen: 0.7,
    sheenColor: new THREE.Color(0xffffff),
    sheenRoughness: 0.7,
    transparent: true,
    opacity: cfg.sailOpacity,
    side: THREE.DoubleSide,
    depthWrite: true,
  });

  const sailJib = sail.clone();
  sailJib.map = cloth.clone();
  sailJib.map!.needsUpdate = true;
  sailJib.opacity = Math.min(0.95, cfg.sailOpacity + 0.05);
  sailJib.color = new THREE.Color(0xfdfbf5);

  const underwater = new THREE.MeshStandardMaterial({
    color: 0x2a3138,
    metalness: 0.25,
    roughness: 0.45,
    side: THREE.DoubleSide,
  });

  const stripe = new THREE.MeshStandardMaterial({
    color: 0x232629,
    metalness: 0.3,
    roughness: 0.5,
    side: THREE.DoubleSide,
  });

  // ---- Interior accommodation materials -------------------------------------
  const soleTex = teak.clone();
  soleTex.needsUpdate = true;
  soleTex.repeat.set(10, 1.2);

  const interiorSole = new THREE.MeshPhysicalMaterial({
    color: 0xd8b07e,
    map: soleTex,
    roughness: 0.48,
    clearcoat: 0.25,
    clearcoatRoughness: 0.5,
    side: THREE.DoubleSide,
  });

  const bulkhead = new THREE.MeshStandardMaterial({
    color: 0xece7db,
    roughness: 0.62,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });

  const interiorWood = new THREE.MeshPhysicalMaterial({
    color: 0xc99a5e,
    map: teak.clone(),
    roughness: 0.44,
    clearcoat: 0.3,
    clearcoatRoughness: 0.45,
  });
  interiorWood.map!.repeat.set(3, 1);
  interiorWood.map!.needsUpdate = true;

  const fabricInterior = new THREE.MeshStandardMaterial({
    color: 0xe2ddd0,
    roughness: 0.9,
    metalness: 0.0,
  });

  const fabricAccent = new THREE.MeshStandardMaterial({
    color: 0x9a6a45,
    roughness: 0.85,
    metalness: 0.0,
  });

  const ceramic = new THREE.MeshStandardMaterial({
    color: 0xf2f1ec,
    roughness: 0.25,
    metalness: 0.0,
  });

  const screen = new THREE.MeshStandardMaterial({
    color: 0x0b1a2a,
    emissive: new THREE.Color(0x1b4a6b),
    emissiveIntensity: 0.85,
    roughness: 0.3,
    metalness: 0.4,
  });

  const lightLens = new THREE.MeshStandardMaterial({
    color: 0xfff2d8,
    emissive: new THREE.Color(0xffd9a0),
    emissiveIntensity: 1.6,
    roughness: 0.4,
  });

  return {
    hull, cabinWhite, deckTeak, deckTeakDark, cushion, glass, mast,
    metalDark, metalPolished, rigging, rope, rubber, sail, sailJib,
    underwater, stripe,
    interiorSole, bulkhead, interiorWood, fabricInterior, fabricAccent,
    ceramic, screen, lightLens,
  };
}

export type { SailboatConfig };
