/**
 * cameraPresets — canonical viewpoints for the asset.
 * ISO is orthographic (product/isometric presentation); the orthogonal
 * views use ortho too; PERSPECTIVE switches to a pinhole camera.
 */
import * as THREE from 'three';

export type CameraPresetName = 'iso' | 'front' | 'side' | 'top' | 'rear' | 'perspective';

export interface CameraPreset {
  name: CameraPresetName;
  label: string;
  position: THREE.Vector3;
  target: THREE.Vector3;
  type: 'ortho' | 'perspective';
}

export const cameraPresets: Record<CameraPresetName, CameraPreset> = {
  iso: {
    name: 'iso',
    label: 'ISO',
    position: new THREE.Vector3(14, 10.5, 14),
    target: new THREE.Vector3(0, 2.4, 0),
    type: 'ortho',
  },
  front: {
    name: 'front',
    label: 'Frente',
    position: new THREE.Vector3(24, 2.6, 0.001),
    target: new THREE.Vector3(0, 2.4, 0),
    type: 'ortho',
  },
  rear: {
    name: 'rear',
    label: 'Popa',
    position: new THREE.Vector3(-24, 2.6, 0.001),
    target: new THREE.Vector3(0, 2.4, 0),
    type: 'ortho',
  },
  side: {
    name: 'side',
    label: 'Perfil',
    position: new THREE.Vector3(0.001, 3.4, 24),
    target: new THREE.Vector3(0, 2.4, 0),
    type: 'ortho',
  },
  top: {
    name: 'top',
    label: 'Planta',
    position: new THREE.Vector3(0.001, 28, 0.001),
    target: new THREE.Vector3(0, 0, 0),
    type: 'ortho',
  },
  perspective: {
    name: 'perspective',
    label: 'Perspectiva',
    position: new THREE.Vector3(15, 9, 15),
    target: new THREE.Vector3(0, 2.2, 0),
    type: 'perspective',
  },
};

/**
 * frameObject — auto-fit any object in the camera from its bounding box.
 * Works for both orthographic (sets frustum) and perspective (moves the
 * camera along its view direction) cameras, so the mast tip, bow, stern
 * and keel bulb are never clipped regardless of proportions.
 */
export function frameObject(
  object: THREE.Object3D,
  camera: THREE.OrthographicCamera | THREE.PerspectiveCamera,
  aspect: number,
  padding = 1.12
) {
  const box = new THREE.Box3().setFromObject(object);
  const center = new THREE.Vector3();
  box.getCenter(center);
  const corners: THREE.Vector3[] = [];
  for (const x of [box.min.x, box.max.x]) {
    for (const y of [box.min.y, box.max.y]) {
      for (const z of [box.min.z, box.max.z]) corners.push(new THREE.Vector3(x, y, z));
    }
  }

  const dir = camera.position.clone().sub(center);
  if (dir.lengthSq() < 1e-6) dir.set(1, 1, 1);
  dir.normalize();
  const up = Math.abs(dir.y) > 0.98 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0);
  const right = new THREE.Vector3().crossVectors(dir, up).normalize();
  const upAxis = new THREE.Vector3().crossVectors(right, dir).normalize();

  let hh = 0;
  let hw = 0;
  let hd = 0;
  for (const c of corners) {
    const rel = c.clone().sub(center);
    hh = Math.max(hh, Math.abs(rel.dot(upAxis)));
    hw = Math.max(hw, Math.abs(rel.dot(right)));
    hd = Math.max(hd, Math.abs(rel.dot(dir)));
  }

  if ((camera as THREE.PerspectiveCamera).isPerspectiveCamera) {
    const persp = camera as THREE.PerspectiveCamera;
    const vFov = THREE.MathUtils.degToRad(persp.fov);
    const distH = hh / Math.tan(vFov / 2);
    const distW = hw / (Math.tan(vFov / 2) * aspect);
    const dist = Math.max(distH, distW) * padding + hd;
    camera.position.copy(center).addScaledVector(dir, Math.max(dist, 1));
    camera.near = 0.1;
    camera.far = Math.max(200, dist * 3 + 10);
    camera.updateProjectionMatrix();
  } else {
    const ortho = camera as THREE.OrthographicCamera;
    const viewH = Math.max(hh * 2, (hw * 2) / aspect) * padding;
    const viewW = viewH * aspect;
    ortho.left = -viewW / 2;
    ortho.right = viewW / 2;
    ortho.top = viewH / 2;
    ortho.bottom = -viewH / 2;
    const dist = camera.position.distanceTo(center);
    ortho.near = Math.max(0.1, dist - hd * 3 - 5);
    ortho.far = dist + hd * 3 + 30;
    ortho.updateProjectionMatrix();
  }
  return center;
}
