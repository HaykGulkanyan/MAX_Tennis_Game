/**
 * Repairs to the build-your-own model's meshes, made once when it loads.
 *
 * There is no Blender on hand to rebuild player.glb, so the modelling faults
 * that show up close are corrected here from the file's own data. Results are
 * cached per source geometry and shared by every clone: treat them as
 * read-only. Coordinates are the bind pose: metres, feet at y=0, facing -Z.
 */

import * as THREE from 'three';

import type { FacialHair } from '../game/avatar';

const { smoothstep, lerp } = THREE.MathUtils;

type Repair = (source: THREE.BufferGeometry) => THREE.BufferGeometry;

function cached(repair: Repair): Repair {
  const done = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>();
  return (source) => {
    let result = done.get(source);
    if (!result) {
      result = repair(source);
      done.set(source, result);
    }
    return result;
  };
}

/* ------------------------------------------------------------------ *
 * Shirt
 * ------------------------------------------------------------------ */

/** Texture rows above this belong to the sleeves (see the shirt print). */
const SLEEVE_V = 0.09;

/** Shirt width by height: fuller at the waist, a touch narrower at the hem. */
const SHIRT_FIT: [y: number, width: number][] = [
  [0.92, 0.965], [0.96, 0.99], [1.0, 1.05], [1.04, 1.15], [1.09, 1.18], [1.15, 1.16], [1.2, 1.07], [1.26, 1],
];

function shirtWidth(y: number): number {
  if (y >= 1.26) return 1;
  let i = 0;
  while (i < SHIRT_FIT.length - 2 && y > SHIRT_FIT[i + 1][0]) i++;
  const [y0, w0] = SHIRT_FIT[i];
  const [y1, w1] = SHIRT_FIT[i + 1];
  return lerp(w0, w1, smoothstep(y, y0, y1));
}

/** The same geometry with extra vertices, each a copy of an existing one. */
function withCopies(source: THREE.BufferGeometry, copies: number[], index: number[]): THREE.BufferGeometry {
  const out = new THREE.BufferGeometry();
  for (const [name, attribute] of Object.entries(source.attributes)) {
    const from = attribute as THREE.BufferAttribute;
    const Values = from.array.constructor as new (n: number) => Float32Array;
    const array = new Values((from.count + copies.length) * from.itemSize);
    array.set(from.array as Float32Array);
    copies.forEach((v, i) => {
      for (let k = 0; k < from.itemSize; k++) {
        array[(from.count + i) * from.itemSize + k] = from.array[v * from.itemSize + k];
      }
    });
    out.setAttribute(name, new THREE.BufferAttribute(array, from.itemSize, from.normalized));
  }
  out.setIndex(index);
  return out;
}

/**
 * Two faults. Triangles joining a sleeve to the torso ran across the cuff trim
 * in the texture, drawing a jagged line over each shoulder: they get their own
 * vertices, wholly on the torso side. And the waist was pinched above a hem
 * that flared like a skirt.
 */
export const repairShirt = cached((source) => {
  const uv = source.getAttribute('uv') as THREE.BufferAttribute;
  const index = Array.from((source.index as THREE.BufferAttribute).array);
  const copies: number[] = [];
  const copyU: number[] = [];
  for (let t = 0; t < index.length; t += 3) {
    const corners = [index[t], index[t + 1], index[t + 2]];
    const torso = corners.find((v) => uv.getY(v) >= SLEEVE_V);
    if (torso === undefined) continue;
    corners.forEach((v, k) => {
      if (uv.getY(v) >= SLEEVE_V) return;
      index[t + k] = uv.count + copies.length;
      copies.push(v);
      copyU.push(uv.getX(torso));
    });
  }
  const out = withCopies(source, copies, index);
  const outUv = out.getAttribute('uv') as THREE.BufferAttribute;
  copyU.forEach((u, i) => outUv.setXY(uv.count + i, u, 0.11));

  const pos = out.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const width = shirtWidth(pos.getY(i));
    if (width === 1 || Math.abs(pos.getX(i)) > 0.215) continue;
    pos.setX(i, pos.getX(i) * width);
    pos.setZ(i, pos.getZ(i) * (1 + (width - 1) * 0.35));
  }
  return out;
});

/* ------------------------------------------------------------------ *
 * Hair and headband
 * ------------------------------------------------------------------ */

/** Short hair came with two loose slabs floating in front of the ears. */
export const repairShortHair = cached((source) => {
  const pos = source.getAttribute('position') as THREE.BufferAttribute;
  const loose = (v: number) =>
    Math.abs(pos.getX(v)) > 0.085 && pos.getY(v) > 1.633 && pos.getY(v) < 1.68 && pos.getZ(v) < -0.042;
  const from = (source.index as THREE.BufferAttribute).array;
  const index: number[] = [];
  for (let t = 0; t < from.length; t += 3) {
    if (loose(from[t]) && loose(from[t + 1]) && loose(from[t + 2])) continue;
    index.push(from[t], from[t + 1], from[t + 2]);
  }
  const out = source.clone();
  out.setIndex(index);
  return out;
});

/** The headband as worn over hair, which otherwise pokes through it. */
export const headbandOverHair = cached((source) => {
  const out = source.clone();
  const pos = out.getAttribute('position') as THREE.BufferAttribute;
  const nor = out.getAttribute('normal') as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i) - 0.014;
    const r = Math.hypot(x, z);
    // Only the outside moves; the inside stays against the forehead.
    if ((nor.getX(i) * x + nor.getZ(i) * z) / r < 0.2) continue;
    // Less at the brow, where there is little or no hair under it.
    const push = lerp(0.01, 0.005, smoothstep(-z, 0.05, 0.1)) / r;
    pos.setX(i, x * (1 + push));
    pos.setZ(i, 0.014 + z * (1 + push));
  }
  return out;
});

/* ------------------------------------------------------------------ *
 * Facial hair: a sheet laid over the real skin of the jaw.
 *
 * Rays from inside the mouth find the skin once. Each style then says how
 * thick it is at every point; where it thins to nothing the sheet dips under
 * the skin, so its edge is a clean curve on the face.
 * ------------------------------------------------------------------ */

type Style = Exclude<FacialHair, 'none'>;

const JAW_CENTRE = new THREE.Vector3(0, 1.6, -0.02);
const AZ = { from: -1.45, to: 1.45, rays: 44, fine: 88 };
const EL = { from: -1.05, to: 0.55, rays: 28, fine: 56 };

function jawRay(az: number, el: number, out: THREE.Vector3): THREE.Vector3 {
  return out.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el));
}

const jaws = new WeakMap<THREE.BufferGeometry, Float32Array>();

/** Distance from the jaw's centre to the skin, over the grid of rays. */
function jawTable(skin: THREE.BufferGeometry): Float32Array {
  const known = jaws.get(skin);
  if (known) return known;
  const pos = skin.getAttribute('position') as THREE.BufferAttribute;
  const index = (skin.index as THREE.BufferAttribute).array;
  const triangles: THREE.Vector3[] = [];
  for (let t = 0; t < index.length; t += 3) {
    const corners = [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(pos, index[t + k]));
    if (corners.every((c) => c.y > 1.49 && c.y < 1.7 && c.z < 0.03 && Math.abs(c.x) < 0.12)) triangles.push(...corners);
  }
  const table = new Float32Array((AZ.rays + 1) * (EL.rays + 1));
  const ray = new THREE.Ray(JAW_CENTRE);
  const hit = new THREE.Vector3();
  for (let e = 0; e <= EL.rays; e++) {
    for (let a = 0; a <= AZ.rays; a++) {
      jawRay(lerp(AZ.from, AZ.to, a / AZ.rays), lerp(EL.from, EL.to, e / EL.rays), ray.direction);
      // The head is a hollow shell: the outermost hit is the face.
      let distance = 0;
      for (let t = 0; t < triangles.length; t += 3) {
        if (!ray.intersectTriangle(triangles[t], triangles[t + 1], triangles[t + 2], false, hit)) continue;
        const d = hit.distanceTo(JAW_CENTRE);
        if (d < 0.14) distance = Math.max(distance, d);
      }
      table[e * (AZ.rays + 1) + a] = distance || 0.09;
    }
  }
  jaws.set(skin, table);
  return table;
}

function sampleJaw(table: Float32Array, u: number, v: number): number {
  const x = u * AZ.rays;
  const y = v * EL.rays;
  const x0 = Math.min(Math.floor(x), AZ.rays - 1);
  const y0 = Math.min(Math.floor(y), EL.rays - 1);
  const at = (a: number, e: number) => table[e * (AZ.rays + 1) + a];
  return lerp(
    lerp(at(x0, y0), at(x0 + 1, y0), x - x0),
    lerp(at(x0, y0 + 1), at(x0 + 1, y0 + 1), x - x0),
    y - y0,
  );
}

/** Below this line is beard: under the lip in front, up to the ears behind. */
function beardLine(a: number): number {
  return 1.581 + 0.045 * smoothstep(a, 0.34, 0.95) + 0.03 * smoothstep(a, 0.95, 1.4);
}

function beard(y: number, a: number, el: number): number {
  return smoothstep(beardLine(a) - y, 0, 0.009) * smoothstep(el, -1.02, -0.75) * (1 - smoothstep(a, 1.3, 1.42));
}

function moustache(y: number, a: number): number {
  const middle = 1.6165 - 0.012 * smoothstep(a, 0.1, 0.42);
  return (1 - smoothstep(Math.abs(y - middle), 0.0015, 0.0075)) * (1 - smoothstep(a, 0.3, 0.44));
}

/** How much of each style there is at a height and angle round the face. */
const COVER: Record<Style, (y: number, a: number, el: number) => number> = {
  stubble: (y, a, el) => Math.max(beard(y, a, el), moustache(y, a) * 0.8),
  beard,
  full: (y, a, el) =>
    Math.max(
      beard(y, a, el),
      moustache(y, a),
      // The strip beside the mouth that joins the two.
      smoothstep(a, 0.32, 0.4) * smoothstep(1.614 - y, 0, 0.008) * beard(1.57, a, el) * smoothstep(el, -1.02, -0.75),
    ),
  goatee: (y, a, el) => beard(y, a, el) * (1 - smoothstep(a, 0.3, 0.46)),
  moustache,
};

const THICKNESS: Record<Style, number> = { stubble: 0.0022, beard: 0.006, full: 0.0095, goatee: 0.007, moustache: 0.006 };

export function facialHairGeometry(style: Style, skin: THREE.BufferGeometry, headBone: number): THREE.BufferGeometry {
  const table = jawTable(skin);
  const columns = AZ.fine + 1;
  const positions: number[] = [];
  const colors: number[] = [];
  const cover: number[] = [];
  const direction = new THREE.Vector3();
  for (let e = 0; e <= EL.fine; e++) {
    for (let a = 0; a <= AZ.fine; a++) {
      const az = lerp(AZ.from, AZ.to, a / AZ.fine);
      const el = lerp(EL.from, EL.to, e / EL.fine);
      const r = sampleJaw(table, a / AZ.fine, e / EL.fine);
      jawRay(az, el, direction);
      const amount = COVER[style](JAW_CENTRE.y + direction.y * r, Math.abs(az), el);
      // Stubble is a shadow on the skin and fades out; the rest has body.
      const lift = style === 'stubble' ? THICKNESS.stubble : lerp(-0.004, THICKNESS[style], amount);
      direction.multiplyScalar(r + lift).add(JAW_CENTRE);
      positions.push(direction.x, direction.y, direction.z);
      colors.push(1, 1, 1, amount);
      cover.push(amount);
    }
  }
  const index: number[] = [];
  for (let e = 0; e < EL.fine; e++) {
    for (let a = 0; a < AZ.fine; a++) {
      const p = e * columns + a;
      if (Math.max(cover[p], cover[p + 1], cover[p + columns], cover[p + columns + 1]) <= 0) continue;
      index.push(p, p + 1, p + columns, p + 1, p + columns + 1, p + columns);
    }
  }
  const count = positions.length / 3;
  const skinIndex = new Uint16Array(count * 4);
  const skinWeight = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    skinIndex[i * 4] = headBone;
    skinWeight[i * 4] = 1;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  if (style === 'stubble') geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 4));
  geometry.setAttribute('skinIndex', new THREE.BufferAttribute(skinIndex, 4));
  geometry.setAttribute('skinWeight', new THREE.BufferAttribute(skinWeight, 4));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}
