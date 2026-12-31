/**
 * Hands for the build-your-own model: four fingers and a thumb closed round
 * the racket's grip, in place of the file's mittens.
 *
 * The hand is described as rounded bones that melt into each other (a distance
 * field) and skinned over once with surface nets. The left hand is the right
 * one mirrored. Results are shared: treat them as read-only. Coordinates are
 * the bind pose: metres, feet at y=0, facing -Z, right hand on +X.
 */

import * as THREE from 'three';

const { smoothstep, clamp } = THREE.MathUtils;

/** From art/player/build_player.py: the joint, the forearm and the grip. */
const WRIST = new THREE.Vector3(0.6107, 1.067, -0.0099);
const FOREARM = new THREE.Vector3(0.7639, -0.6408, -0.0765).normalize();
const GRIP = new THREE.Vector3(0.6577, 1.0328, -0.0099);
/** The hand's own axes: along the handle to the racket head, out of the palm, and to the knuckles. */
const SHAFT = new THREE.Vector3(0.276, -0.231, -0.93).normalize();
const PALM = new THREE.Vector3(-0.643, -0.766, 0).normalize();
const REACH = new THREE.Vector3(0.766, -0.643, 0).addScaledVector(SHAFT, -0.36).normalize();

/** Past this point along the forearm the file's own hand begins. */
const CUFF = -0.034;

type P3 = [reach: number, palm: number, shaft: number];
type Bone = { a: P3; b: P3; ra: number; rb: number };

function local(world: THREE.Vector3): P3 {
  const q = world.clone().sub(GRIP);
  return [q.dot(REACH), q.dot(PALM), q.dot(SHAFT)];
}

/** Distance to a bone whose thickness changes along it. */
function toBone(x: number, y: number, z: number, { a, b, ra, rb }: Bone): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const dz = b[2] - a[2];
  const px = x - a[0];
  const py = y - a[1];
  const pz = z - a[2];
  const t = clamp((px * dx + py * dy + pz * dz) / (dx * dx + dy * dy + dz * dz), 0, 1);
  return Math.hypot(px - dx * t, py - dy * t, pz - dz * t) - (ra + (rb - ra) * t);
}

/** The smaller of two distances, with a fillet `k` wide where they meet. */
function melt(a: number, b: number, k: number): number {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
}

const chain = (points: P3[], radii: number[]): Bone[] =>
  points.slice(1).map((b, i) => ({ a: points[i], b, ra: radii[i], rb: radii[i + 1] }));

/** Along the handle: where each finger sits, how thick and how long it is. */
const FINGERS = [
  { shaft: 0.0275, r: 0.0088, reach: 1 },
  { shaft: 0.0085, r: 0.0092, reach: 1.04 },
  { shaft: -0.0105, r: 0.0088, reach: 1 },
  { shaft: -0.0285, r: 0.0076, reach: 0.9 },
];

function finger({ shaft, r, reach }: (typeof FINGERS)[number]): Bone[] {
  // Round the handle from the knuckle, over the far side and back to the palm.
  const joints: [angle: number, radius: number][] = [[0.42, 0.031], [1.55 * reach, 0.0305], [2.65 * reach, 0.0275], [3.5 * reach, 0.0255]];
  return chain(
    joints.map(([angle, radius], i): P3 => [Math.sin(angle) * radius, -Math.cos(angle) * radius, shaft + (i === 0 ? 0 : 0.0012 * i)]),
    [r * 1.12, r * 1.05, r, r * 0.86],
  );
}

const wristEnd = local(WRIST.clone().addScaledVector(FOREARM, -0.052));
const wrist = local(WRIST);

const PALM_BONES: Bone[] = [
  // The wrist, as thick as the arm it meets.
  { a: wristEnd, b: wrist, ra: 0.0322, rb: 0.0262 },
  // The back of the hand, out to each knuckle.
  ...FINGERS.map(({ shaft, r }): Bone => ({
    a: [wrist[0] + 0.006, -0.008, wrist[2] + shaft * 0.55 + 0.006], b: [0.0125, -0.0275, shaft], ra: 0.0165, rb: r * 1.25,
  })),
  // The heel of the hand, on the near side of the handle.
  { a: [-0.045, 0.004, -0.022], b: [-0.024, 0.013, -0.03], ra: 0.0155, rb: 0.011 },
  { a: [-0.045, 0.002, -0.006], b: [-0.026, 0.012, 0.018], ra: 0.017, rb: 0.0125 },
];
const FINGER_BONES = FINGERS.map(finger);
const THUMB_BONES = chain(
  [[-0.036, 0.004, 0.008], [-0.021, 0.019, 0.034], [0.0, 0.0285, 0.0465], [0.02, 0.0235, 0.05]],
  [0.0145, 0.0118, 0.0102, 0.0084],
);

function toHand(x: number, y: number, z: number): number {
  let palm = 1;
  for (const bone of PALM_BONES) palm = melt(palm, toBone(x, y, z, bone), 0.009);
  let fingers = 1;
  for (const bones of FINGER_BONES) {
    let one = 1;
    for (const bone of bones) one = melt(one, toBone(x, y, z, bone), 0.003);
    // Barely melted together, so there is a crease between fingers.
    fingers = melt(fingers, one, 0.0012);
  }
  let thumb = 1;
  for (const bone of THUMB_BONES) thumb = melt(thumb, toBone(x, y, z, bone), 0.004);
  return Math.min(melt(palm, melt(palm, fingers, 0.007), 0.001), melt(palm, thumb, 0.012), fingers);
}

const CELL = 0.0042;
const FROM: P3 = [-0.112, -0.052, -0.062];
const SIZE = [40, 25, 32];

type Hand = { position: number[]; normal: number[]; index: number[] };

/** Surface nets: one vertex per cell the skin passes through. */
function sculpt(): Hand {
  const [nx, ny, nz] = SIZE;
  const field = new Float32Array(nx * ny * nz);
  const at = (i: number, j: number, k: number) => i + nx * (j + ny * k);
  for (let k = 0; k < nz; k++) {
    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++) {
        field[at(i, j, k)] = toHand(FROM[0] + i * CELL, FROM[1] + j * CELL, FROM[2] + k * CELL);
      }
    }
  }
  const vertexOf = new Int32Array(field.length).fill(-1);
  const hand: Hand = { position: [], normal: [], index: [] };
  const world = new THREE.Vector3();
  const slope = new THREE.Vector3();
  const e = 0.0006;
  for (let k = 0; k < nz - 1; k++) {
    for (let j = 0; j < ny - 1; j++) {
      for (let i = 0; i < nx - 1; i++) {
        let crossings = 0;
        const sum = [0, 0, 0];
        for (let c = 0; c < 8; c++) {
          const p = [c & 1, (c >> 1) & 1, (c >> 2) & 1];
          const from = field[at(i + p[0], j + p[1], k + p[2])];
          for (let axis = 0; axis < 3; axis++) {
            if (p[axis]) continue;
            const q = [...p];
            q[axis] = 1;
            const to = field[at(i + q[0], j + q[1], k + q[2])];
            if (from < 0 === to < 0) continue;
            const t = from / (from - to);
            for (let n = 0; n < 3; n++) sum[n] += n === axis ? t : p[n];
            crossings++;
          }
        }
        if (!crossings) continue;
        let x = FROM[0] + (i + sum[0] / crossings) * CELL;
        let y = FROM[1] + (j + sum[1] / crossings) * CELL;
        let z = FROM[2] + (k + sum[2] / crossings) * CELL;
        const d = toHand(x, y, z);
        slope
          .set(
            toHand(x + e, y, z) - toHand(x - e, y, z),
            toHand(x, y + e, z) - toHand(x, y - e, z),
            toHand(x, y, z + e) - toHand(x, y, z - e),
          )
          .normalize();
        // Settle exactly onto the skin.
        x -= slope.x * d;
        y -= slope.y * d;
        z -= slope.z * d;
        vertexOf[at(i, j, k)] = hand.position.length / 3;
        world.copy(GRIP).addScaledVector(REACH, x).addScaledVector(PALM, y).addScaledVector(SHAFT, z);
        hand.position.push(world.x, world.y, world.z);
        world.set(0, 0, 0).addScaledVector(REACH, slope.x).addScaledVector(PALM, slope.y).addScaledVector(SHAFT, slope.z);
        hand.normal.push(world.x, world.y, world.z);
      }
    }
  }
  // A face across every grid edge the skin crosses.
  const step = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  for (let k = 1; k < nz - 1; k++) {
    for (let j = 1; j < ny - 1; j++) {
      for (let i = 1; i < nx - 1; i++) {
        const inside = field[at(i, j, k)] < 0;
        for (let axis = 0; axis < 3; axis++) {
          const s = step[axis];
          if (inside === field[at(i + s[0], j + s[1], k + s[2])] < 0) continue;
          const u = step[(axis + 1) % 3];
          const v = step[(axis + 2) % 3];
          const cell = (a: number, b: number) =>
            vertexOf[at(i - a * u[0] - b * v[0], j - a * u[1] - b * v[1], k - a * u[2] - b * v[2])];
          const [p, q, r, t] = [cell(0, 0), cell(1, 0), cell(1, 1), cell(0, 1)];
          if (inside) hand.index.push(p, q, r, p, r, t);
          else hand.index.push(p, r, q, p, t, r);
        }
      }
    }
  }
  // The hand's axes may be left-handed; make the faces agree with the normals.
  const corner = (n: number) => new THREE.Vector3().fromArray(hand.position, hand.index[n] * 3);
  const face = corner(1).sub(corner(0)).cross(corner(2).sub(corner(0)));
  if (face.dot(new THREE.Vector3().fromArray(hand.normal, hand.index[0] * 3)) < 0) hand.index.reverse();
  return hand;
}

type ArmBones = { hand: [left: number, right: number]; forearm: [left: number, right: number] };

let hands: THREE.BufferGeometry | null = null;

/** Both hands, bound to the arms; they bend with the wrist like the arm does. */
export function handsGeometry(bones: ArmBones): THREE.BufferGeometry {
  if (hands) return hands;
  const right = sculpt();
  const count = right.position.length / 3;
  const position = [...right.position];
  const normal = [...right.normal];
  for (let i = 0; i < count * 3; i += 3) {
    position.push(-right.position[i], right.position[i + 1], right.position[i + 2]);
    normal.push(-right.normal[i], right.normal[i + 1], right.normal[i + 2]);
  }
  const index = [...right.index];
  for (let n = 0; n < right.index.length; n += 3) {
    index.push(right.index[n] + count, right.index[n + 2] + count, right.index[n + 1] + count);
  }
  const skinIndex = new Uint16Array(count * 8);
  const skinWeight = new Float32Array(count * 8);
  const p = new THREE.Vector3();
  for (let i = 0; i < count * 2; i++) {
    const side = i < count ? 1 : 0;
    p.fromArray(right.position, (i % count) * 3).sub(WRIST);
    const bend = smoothstep(p.dot(FOREARM), CUFF, 0.022);
    skinIndex[i * 4] = bones.hand[side];
    skinIndex[i * 4 + 1] = bones.forearm[side];
    skinWeight[i * 4] = bend;
    skinWeight[i * 4 + 1] = 1 - bend;
  }
  hands = new THREE.BufferGeometry();
  hands.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  hands.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  hands.setAttribute('skinIndex', new THREE.BufferAttribute(skinIndex, 4));
  hands.setAttribute('skinWeight', new THREE.BufferAttribute(skinWeight, 4));
  hands.setIndex(index);
  return hands;
}

const bare = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>();

/** The body's skin with its own hands taken off, closed inside the new wrists. */
export function withoutHands(skin: THREE.BufferGeometry): THREE.BufferGeometry {
  const known = bare.get(skin);
  if (known) return known;
  const pos = (skin.getAttribute('position') as THREE.BufferAttribute).clone();
  const beyond = new Uint8Array(pos.count);
  const p = new THREE.Vector3();
  const stump = WRIST.clone().addScaledVector(FOREARM, CUFF + 0.012);
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i);
    const side = Math.sign(p.x);
    p.x = Math.abs(p.x);
    if (p.x < 0.5) continue;
    const along = p.sub(WRIST).dot(FOREARM);
    if (along < CUFF) {
      // The last of the arm slims down, so the new wrist closes over it.
      const slim = 0.25 * smoothstep(along, -0.054, -0.04);
      if (slim === 0) continue;
      p.addScaledVector(FOREARM, -along).multiplyScalar(1 - slim).addScaledVector(FOREARM, along).add(WRIST);
      pos.setXYZ(i, p.x * side, p.y, p.z);
      continue;
    }
    beyond[i] = 1;
    pos.setXYZ(i, stump.x * side, stump.y, stump.z);
  }
  const from = (skin.index as THREE.BufferAttribute).array;
  const index: number[] = [];
  for (let t = 0; t < from.length; t += 3) {
    if (beyond[from[t]] && beyond[from[t + 1]] && beyond[from[t + 2]]) continue;
    index.push(from[t], from[t + 1], from[t + 2]);
  }
  const out = skin.clone();
  out.setAttribute('position', pos);
  out.setIndex(index);
  bare.set(skin, out);
  return out;
}
