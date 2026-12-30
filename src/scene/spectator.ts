/**
 * The shape of a seated spectator, as two small meshes drawn once per person:
 * the body (shirt, sleeves, legs, shoes) and the head (with hair). Each part's
 * shade is baked in, and the person's own shirt or skin colour multiplies it,
 * which is how one mesh makes a whole varied crowd.
 *
 * Feet at y = 0, facing +Z.
 */

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

function part(
  geometry: THREE.BufferGeometry,
  shade: string,
  at: [number, number, number],
  turn: [number, number, number] = [0, 0, 0],
  scale: [number, number, number] = [1, 1, 1],
): THREE.BufferGeometry {
  const matrix = new THREE.Matrix4().compose(
    new THREE.Vector3(...at),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)),
    new THREE.Vector3(...scale),
  );
  const g = geometry.applyMatrix4(matrix);
  const color = new THREE.Color(shade);
  const count = g.getAttribute('position').count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) color.toArray(colors, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  g.deleteAttribute('uv');
  return g;
}

/** Shoulder height and head centre, for placing the rest. */
export const SHOULDER_Y = 0.72;
export const HEAD_Y = 0.94;

/*
 * There are over a thousand of these on screen, so every part is as simple as
 * it can be: open tubes for limbs, and corner points shared between faces.
 */
const limb = (top: number, bottom: number, length: number) => new THREE.CylinderGeometry(top, bottom, length, 4, 1, true);

export function bodyGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [
    part(new THREE.SphereGeometry(0.2, 7, 5), '#ffffff', [0, 0.51, 0], [0, 0, 0], [1, 1.55, 0.68]),
  ];
  for (const s of [-1, 1]) {
    // Sleeve and forearm, hands resting on the knees.
    parts.push(part(limb(0.07, 0.06, 0.3), '#e8e8e8', [s * 0.215, 0.56, 0.03], [-0.25, 0, s * 0.2]));
    parts.push(part(limb(0.042, 0.042, 0.26), '#c49a7c', [s * 0.2, 0.37, 0.17], [1.15, 0, -s * 0.2]));
    // Thigh and shin.
    parts.push(part(limb(0.085, 0.075, 0.36), '#3a4152', [s * 0.1, 0.27, 0.18], [1.5, 0, 0]));
    parts.push(part(limb(0.07, 0.055, 0.3), '#343a49', [s * 0.1, 0.13, 0.35]));
  }
  return mergeGeometries(parts);
}

export function headGeometry(): THREE.BufferGeometry {
  return mergeGeometries([
    part(new THREE.SphereGeometry(0.115, 7, 5), '#ffffff', [0, 0, 0], [0, 0, 0], [0.92, 1.2, 1]),
    // Hair: a cap over the crown and the back of the head.
    part(new THREE.SphereGeometry(0.13, 7, 3, 0, Math.PI * 2, 0, Math.PI * 0.52), '#4a3428', [0, 0.022, -0.018], [-0.42, 0, 0], [0.98, 1.08, 1]),
  ]);
}
