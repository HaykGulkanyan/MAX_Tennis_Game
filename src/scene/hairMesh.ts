/**
 * Hair for the build-your-own model, made of overlapping locks.
 *
 * The file's own hair was a smooth helmet per style. Here every style is a
 * dark cap over the scalp with locks laid on it: flattened, tapering tubes
 * that follow the way that style is combed. Roots are darker than tips, which
 * is what lets the locks read as hair under flat light.
 *
 * Geometry is made once per style and fit and then shared: treat it as
 * read-only. Coordinates are the bind pose: metres, feet at y=0, facing -Z.
 */

import * as THREE from 'three';

import type { Avatar } from '../game/avatar';

const { smoothstep, lerp } = THREE.MathUtils;

export type HairStyle = Exclude<Avatar['hairStyle'], 'none'>;
/** What is worn over it: hair is pressed flat where a band or cap sits. */
export type HairFit = 'free' | 'band' | 'cap';

/** The scalp, as an ellipsoid. */
const CENTRE = new THREE.Vector3(0, 1.691, 0.0145);
const SCALP = new THREE.Vector3(0.1005, 0.1155, 0.1145);

type Hairline = { front: number; side: number; back: number };

/** Height on the unit scalp where hair starts; 0 is the front, PI the back. */
function hairlineAt(line: Hairline, phi: number): number {
  const b = (line.front - line.back) / 2;
  const middle = (line.front + line.back) / 2;
  return (middle + line.side) / 2 + b * Math.cos(phi) + ((middle - line.side) / 2) * Math.cos(2 * phi);
}

/** A direction on the unit scalp from its angle round the head and height. */
function facing(phi: number, y: number): THREE.Vector3 {
  const r = Math.sqrt(Math.max(0, 1 - y * y));
  return new THREE.Vector3(Math.sin(phi) * r, y, -Math.cos(phi) * r);
}

const angleOf = (d: THREE.Vector3) => Math.atan2(d.x, -d.z);

function normalAt(d: THREE.Vector3): THREE.Vector3 {
  return d.clone().divide(SCALP).normalize();
}

/** A point `lift` metres above the scalp. */
function above(d: THREE.Vector3, lift: number): THREE.Vector3 {
  return d.clone().multiply(SCALP).addScaledVector(normalAt(d), lift).add(CENTRE);
}

/** Evenly spread directions over the whole sphere. */
function spread(count: number): THREE.Vector3[] {
  return Array.from({ length: count }, (_, i) => {
    const y = 1 - (2 * (i + 0.5)) / count;
    return facing(i * 2.39996, y);
  });
}

type Lock = {
  path: THREE.Vector3[];
  /** Which way is up off the head, for the flat of the lock. */
  up: THREE.Vector3[];
  width: number;
  thick: number;
  shade: number;
  /** Width along the lock, 0 at the root to 1 at the tip. */
  taper?: (t: number) => number;
  /** Leave this one alone when a cap or band presses the rest flat. */
  loose?: boolean;
};

/** Thin at both ends, so neither shows as an edge. */
const strand = (t: number) => (0.25 + 0.75 * smoothstep(t, 0, 0.35)) * (1 - 0.9 * smoothstep(t, 0.4, 1));
const pointed = (t: number) => (0.72 + 0.28 * smoothstep(t, 0, 0.3)) * (1 - 0.92 * smoothstep(t, 0.45, 1));

class HairBuilder {
  private position: number[] = [];
  private color: number[] = [];
  private index: number[] = [];
  private loose: boolean[] = [];
  private state: number;

  constructor(seed: number) {
    this.state = seed;
  }

  /** Repeatable randomness from -1 to 1: a style always looks the same. */
  jitter(): number {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let t = this.state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return (((t ^ (t >>> 14)) >>> 0) / 4294967296) * 2 - 1;
  }

  vertex(p: THREE.Vector3, shade: number, loose = false): number {
    this.position.push(p.x, p.y, p.z);
    this.color.push(shade, shade, shade);
    this.loose.push(loose);
    return this.loose.length - 1;
  }

  /** A closed sheet of rows and columns, wrapping round. */
  sheet(columns: number, rows: number, at: (u: number, v: number) => { p: THREE.Vector3; shade: number }): void {
    const first = this.loose.length;
    for (let r = 0; r <= rows; r++) {
      for (let c = 0; c < columns; c++) {
        const { p, shade } = at(c / columns, r / rows);
        this.vertex(p, shade);
      }
    }
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < columns; c++) {
        const a = first + r * columns + c;
        const b = first + r * columns + ((c + 1) % columns);
        this.index.push(a, b, a + columns, b, b + columns, a + columns);
      }
    }
  }

  /** The dark layer under the locks, tucked under the skin at the hairline. */
  cap(line: Hairline, lift: number, shade = 0.55, halfWidth = 9): void {
    this.sheet(56, 30, (u, v) => {
      const d = facing(u * Math.PI * 2 - Math.PI, Math.cos(v * Math.PI));
      const start = hairlineAt(line, angleOf(d));
      let k = smoothstep(d.y, start - 0.1, start + 0.02);
      k *= 1 - smoothstep(Math.abs(d.x), halfWidth, halfWidth + 0.1);
      const p = above(d, lift).sub(CENTRE).multiplyScalar(0.8 + 0.2 * k).add(CENTRE);
      return { p, shade };
    });
  }

  lock({ path, up, width, thick, shade, taper = pointed, loose = false }: Lock): void {
    const first = this.loose.length;
    const last = path.length - 1;
    // Fine strands are too thin to show how round they are.
    const sides = width < 0.0095 ? 4 : 6;
    const tangent = new THREE.Vector3();
    const side = new THREE.Vector3();
    const out = new THREE.Vector3();
    path.forEach((p, i) => {
      const t = i / last;
      tangent.subVectors(path[Math.min(i + 1, last)], path[Math.max(i - 1, 0)]).normalize();
      side.crossVectors(tangent, up[i]).normalize();
      out.crossVectors(side, tangent);
      const size = taper(t);
      for (let k = 0; k < sides; k++) {
        const a = (k / sides) * Math.PI * 2;
        const ring = p
          .clone()
          .addScaledVector(side, Math.cos(a) * width * size)
          .addScaledVector(out, Math.sin(a) * thick * size);
        // Dark at the root and in the gaps between locks, lighter on top.
        const light = lerp(0.62, 1.06, smoothstep(t, 0, 0.55)) * lerp(0.78, 1.06, (Math.sin(a) + 1) / 2);
        this.vertex(ring, shade * light, loose);
      }
    });
    for (let i = 0; i < last; i++) {
      for (let k = 0; k < sides; k++) {
        const a = first + i * sides + k;
        const b = first + i * sides + ((k + 1) % sides);
        this.index.push(a, b, a + sides, b, b + sides, a + sides);
      }
    }
    const tip = this.vertex(path[last], shade * 1.06, loose);
    const root = this.vertex(path[0], shade * 0.55, loose);
    for (let k = 0; k < sides; k++) {
      const next = (k + 1) % sides;
      this.index.push(first + last * sides + k, first + last * sides + next, tip, first + next, first + k, root);
    }
  }

  /** A lock lying on the scalp, from one direction to another. */
  combed(from: THREE.Vector3, to: THREE.Vector3, lift: (t: number) => number, look: Omit<Lock, 'path' | 'up'>, steps = 6): void {
    const path: THREE.Vector3[] = [];
    const up: THREE.Vector3[] = [];
    for (let i = 0; i <= steps; i++) {
      const d = from.clone().lerp(to, i / steps).normalize();
      path.push(above(d, lift(i / steps)));
      up.push(normalAt(d));
    }
    this.lock({ path, up, ...look });
  }

  shade(): number {
    return 0.94 + this.jitter() * 0.14;
  }

  build(fit: HairFit, headBone: number): THREE.BufferGeometry {
    const count = this.loose.length;
    if (fit !== 'free') this.press(fit);
    const skinIndex = new Uint16Array(count * 4);
    const skinWeight = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      skinIndex[i * 4] = headBone;
      skinWeight[i * 4] = 1;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.position, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.color, 3));
    geometry.setAttribute('skinIndex', new THREE.BufferAttribute(skinIndex, 4));
    geometry.setAttribute('skinWeight', new THREE.BufferAttribute(skinWeight, 4));
    geometry.setIndex(this.index);
    geometry.computeVertexNormals();
    return geometry;
  }

  /** Flatten hair to the scalp where the headband runs or the cap sits. */
  private press(fit: HairFit): void {
    const q = new THREE.Vector3();
    for (let i = 0; i < this.loose.length; i++) {
      if (this.loose[i]) continue;
      q.fromArray(this.position, i * 3);
      const height = q.y + 0.3 * q.z;
      const under =
        fit === 'cap'
          ? smoothstep(height, 1.655, 1.682)
          : smoothstep(height, 1.68, 1.699) * (1 - smoothstep(height, 1.73, 1.79));
      if (under === 0) continue;
      const size = q.sub(CENTRE).divide(SCALP).length();
      const flat = Math.min(size, 1 + 0.004 / 0.105);
      q.multiplyScalar(lerp(1, flat / size, under)).multiply(SCALP).add(CENTRE);
      q.toArray(this.position, i * 3);
    }
  }
}

/* ------------------------------------------------------------------ *
 * The styles
 * ------------------------------------------------------------------ */

const SHORT_LINE: Hairline = { front: 0.42, side: -0.2, back: -0.68 };

/** Close-cut hair on the sides and back, combed down and backwards. */
function shortSides(hair: HairBuilder, line: Hairline, count: number, below: number): void {
  for (const d of spread(count)) {
    const phi = angleOf(d);
    if (d.y < hairlineAt(line, phi) + 0.04 || d.y > below) continue;
    const to = d.clone().add(new THREE.Vector3(0, -0.42 + hair.jitter() * 0.07, 0.34 + hair.jitter() * 0.12)).normalize();
    // Never past the hairline, onto the neck or the ear.
    to.y = Math.max(to.y, hairlineAt(line, angleOf(to)) - 0.04);
    const height = 0.0042 + hair.jitter() * 0.0012;
    hair.combed(d, to.normalize(), (t) => lerp(-0.002, height, smoothstep(t, 0, 0.35)) - 0.003 * t * t, {
      width: 0.0072, thick: 0.0028, shade: hair.shade(), taper: strand,
    }, 4);
  }
}

function short(hair: HairBuilder): void {
  hair.cap(SHORT_LINE, 0.0015);
  shortSides(hair, SHORT_LINE, 640, 0.62);
  // The top, swept back and to one side.
  for (const d of spread(300)) {
    if (d.y < 0.5 || d.y < hairlineAt(SHORT_LINE, angleOf(d)) + 0.05) continue;
    const to = d.clone().add(new THREE.Vector3(0.3 + hair.jitter() * 0.1, -0.15, 0.8 + hair.jitter() * 0.12)).normalize();
    const height = 0.0095 + hair.jitter() * 0.002;
    hair.combed(d, to, (t) => lerp(0.001, height, smoothstep(t, 0, 0.3)) - 0.007 * t ** 3, {
      width: 0.0098, thick: 0.0048, shade: hair.shade(), taper: strand,
    }, 6);
  }
  // The quiff: up off the forehead, then over.
  for (let i = 0; i < 26; i++) {
    const across = (i / 25) * 2 - 1;
    const phi = across * 0.92;
    const from = facing(phi, hairlineAt(SHORT_LINE, phi) + 0.02 + 0.02 * hair.jitter());
    const to = from.clone().add(new THREE.Vector3(0.34 + hair.jitter() * 0.08, 0.62, 0.62)).normalize();
    const height = (0.024 - 0.012 * across * across) + hair.jitter() * 0.003;
    hair.combed(from, to, (t) => height * Math.sin(Math.PI * (0.06 + 0.8 * t)) + 0.002, {
      width: 0.0112, thick: 0.0062, shade: hair.shade() * 1.04,
    }, 8);
  }
}

function spiky(hair: HairBuilder): void {
  hair.cap(SHORT_LINE, 0.0015);
  shortSides(hair, SHORT_LINE, 640, 0.62);
  for (const d of spread(290)) {
    if (d.y < 0.46 || d.y < hairlineAt(SHORT_LINE, angleOf(d)) + 0.03) continue;
    const n = normalAt(d);
    // Up and a little forward at the front, fanning out behind.
    const lean = new THREE.Vector3(d.x * 0.5 + hair.jitter() * 0.3, 0.75, d.z * 0.45 + hair.jitter() * 0.28);
    const way = n.clone().multiplyScalar(0.35).add(lean).normalize();
    const length = lerp(0.042, 0.066, smoothstep(d.y, 0.45, 0.85)) * (1 + hair.jitter() * 0.2);
    const bend = new THREE.Vector3(hair.jitter() * 0.3, -0.1, 0.28 + hair.jitter() * 0.2);
    const root = above(d, -0.004);
    const path = [0, 0.22, 0.45, 0.7, 1].map((t) =>
      root.clone().addScaledVector(way, length * t).addScaledVector(bend, length * 0.5 * t * t),
    );
    // The flat of each spike faces a different way.
    const up = new THREE.Vector3(hair.jitter(), 0.15, hair.jitter() - 0.4).normalize();
    hair.lock({ path, up: path.map(() => up), width: 0.0112, thick: 0.0075, shade: hair.shade(),
      taper: (t) => 1 - 0.96 * t ** 1.25 });
  }
}

/** Take the corners out of a path, keeping its ends. */
function soften(path: THREE.Vector3[]): void {
  for (let pass = 0; pass < 3; pass++) {
    const was = path.map((p) => p.clone());
    for (let i = 1; i < path.length - 1; i++) path[i].multiplyScalar(2).add(was[i - 1]).add(was[i + 1]).multiplyScalar(0.25);
  }
}

const LONG_LINE: Hairline = { front: 0.42, side: -0.1, back: -0.6 };

function long(hair: HairBuilder): void {
  hair.cap(LONG_LINE, 0.0015);
  // From a parting over to each side, down past the ears to the shoulders.
  for (const layer of [0, 1]) {
    for (const side of [-1, 1]) {
      const count = layer === 0 ? 18 : 17;
      for (let i = 0; i < count; i++) {
        const q = (i + layer * 0.5) / (count - 0.5);
        const phi = side * lerp(1.12, Math.PI - 0.02, q);
        // The parting runs from the forehead to the crown.
        const back = lerp(1.02, -0.85, Math.min(1, q * 1.15));
        const root = new THREE.Vector3(0.05 + side * 0.03, Math.cos(back), -Math.sin(back)).normalize();
        const hang = facing(phi, 0.02);
        const lift = 0.006 + layer * 0.005 + hair.jitter() * 0.0015;
        const overEar = 0.013 * (1 - smoothstep(Math.abs(Math.abs(phi) - 1.55), 0.35, 0.9));
        const end = 1.452 + hair.jitter() * 0.018 - 0.014 * smoothstep(q, 0.4, 1);
        const wave = hair.jitter() * Math.PI;
        const path: THREE.Vector3[] = [];
        const up: THREE.Vector3[] = [];
        for (let s = 0; s <= 5; s++) {
          const t = s / 5;
          const d = root.clone().lerp(hang, t).normalize();
          path.push(above(d, lift * (0.2 + 0.8 * smoothstep(t, 0, 0.4)) + overEar * smoothstep(t, 0.55, 1)));
          up.push(normalAt(d));
        }
        const from = path[5];
        const outward = new THREE.Vector3(Math.sin(phi), 0, -Math.cos(phi));
        for (let s = 1; s <= 7; s++) {
          const t = s / 7;
          const p = from.clone();
          p.y = lerp(from.y, end, t);
          // In under the jaw, then out again where it meets the shoulders.
          p.addScaledVector(outward, -0.02 * Math.sin(Math.PI * Math.min(1, t * 0.9)) + 0.005 * Math.sin(t * 7 + wave) * t);
          path.push(p);
          up.push(outward);
        }
        soften(path);
        hair.lock({ path, up, width: 0.0155, thick: 0.0068, shade: hair.shade(),
          taper: (t) => lerp(0.55, 1, smoothstep(t, 0, 0.3)) * (1 - 0.85 * smoothstep(t, 0.78, 1)) });
      }
    }
  }
}

const PONY_LINE: Hairline = { front: 0.42, side: -0.18, back: -0.64 };

function ponytail(hair: HairBuilder): void {
  hair.cap(PONY_LINE, 0.0015);
  const tie = new THREE.Vector3(0, 0.3, 0.954).normalize();
  // Pulled back tight from the whole hairline to the tie.
  for (const row of [0, 1, 2]) {
    const count = [64, 48, 28][row];
    for (let i = 0; i < count; i++) {
      const phi = ((i + 0.5 + hair.jitter() * 0.2) / count) * Math.PI * 2 - Math.PI;
      const start = hairlineAt(PONY_LINE, phi);
      const from = facing(phi, row === 0 ? start - 0.03 : lerp(start, 0.96, row * 0.3 + hair.jitter() * 0.1));
      // Over the top of the head, not straight through it.
      const over = from.clone().add(tie);
      const middle = over.lengthSq() < 0.5 ? new THREE.Vector3(from.x * 0.4, 1, 0.1) : over;
      middle.normalize();
      const path: THREE.Vector3[] = [];
      const up: THREE.Vector3[] = [];
      const height = 0.0045 + row * 0.0012 + hair.jitter() * 0.001;
      for (let s = 0; s <= 8; s++) {
        const t = s / 8;
        const d = t < 0.5 ? from.clone().lerp(middle, t * 2) : middle.clone().lerp(tie, t * 2 - 1);
        d.normalize();
        path.push(above(d, lerp(-0.004, height, smoothstep(t, 0, 0.22)) + 0.006 * smoothstep(t, 0.7, 1)));
        up.push(normalAt(d));
      }
      hair.lock({ path, up, width: 0.0092, thick: 0.0036, shade: hair.shade(),
        taper: (t) => (0.3 + 0.7 * smoothstep(t, 0, 0.3)) * (1 - 0.5 * smoothstep(t, 0.5, 1)) });
    }
  }
  // The band round the tail, then the tail itself.
  const knot = above(tie, 0.012);
  const out = normalAt(tie);
  const right = new THREE.Vector3(1, 0, 0);
  const high = new THREE.Vector3().crossVectors(out, right).normalize();
  const round = (a: number, r: number, along: number) =>
    knot.clone().addScaledVector(right, Math.cos(a) * r).addScaledVector(high, Math.sin(a) * r).addScaledVector(out, along);
  hair.sheet(18, 6, (u, v) => {
    const a = v * Math.PI * 2;
    return { p: round(u * Math.PI * 2, 0.0155 + Math.cos(a) * 0.0055, 0.004 + Math.sin(a) * 0.006), shade: 0.16 };
  });
  const spine = new THREE.CatmullRomCurve3(
    [[0, 0, -0.004], [0, 0.012, 0.03], [0, -0.012, 0.062], [0, -0.075, 0.075], [0, -0.145, 0.062], [0, -0.2, 0.052], [0, -0.238, 0.066]].map(
      ([x, y, z]) => knot.clone().add(new THREE.Vector3(x, y, z)),
    ),
  );
  for (let i = 0; i < 24; i++) {
    const inner = i >= 15;
    const a = (i / (inner ? 9 : 15)) * Math.PI * 2;
    const length = 0.84 + 0.16 * Math.abs(hair.jitter());
    const wave = hair.jitter() * 3;
    const path: THREE.Vector3[] = [];
    const up: THREE.Vector3[] = [];
    for (let s = 0; s <= 11; s++) {
      const t = (s / 11) * length;
      const along = spine.getTangent(t);
      const outward = new THREE.Vector3().crossVectors(right, along).normalize();
      const r = (inner ? 0.5 : 1) * lerp(0.009, 0.025, smoothstep(t, 0, 0.35)) * (1 - 0.72 * smoothstep(t, 0.55, 1));
      const way = right.clone().multiplyScalar(Math.cos(a)).addScaledVector(outward, Math.sin(a));
      path.push(spine.getPoint(t).addScaledVector(way, r).addScaledVector(right, 0.004 * t * Math.sin(t * 6 + wave)));
      up.push(way);
    }
    hair.lock({ path, up, width: 0.0125, thick: 0.007, shade: hair.shade(), loose: true,
      taper: (t) => lerp(0.5, 1, smoothstep(t, 0, 0.25)) * (1 - 0.92 * smoothstep(t, 0.6, 1)) });
  }
}

const AFRO_LINE: Hairline = { front: 0.4, side: -0.3, back: -0.7 };

function afro(hair: HairBuilder): void {
  // Hundreds of small curls pressed into one soft round shape.
  const curls = spread(360).map((d) => ({
    d: d.add(new THREE.Vector3(hair.jitter(), hair.jitter(), hair.jitter()).multiplyScalar(0.03)).normalize(),
    size: 0.17 + hair.jitter() * 0.03,
    tone: hair.shade(),
  }));
  const shape = new THREE.Vector3(0.143, 0.146, 0.143);
  hair.sheet(128, 76, (u, v) => {
    const d = facing(u * Math.PI * 2 - Math.PI, Math.cos(v * Math.PI));
    let bump = 0;
    let tone = 0.9;
    for (const curl of curls) {
      const near = curl.d.distanceToSquared(d) / (curl.size * curl.size);
      if (near >= 1) continue;
      const rise = Math.sqrt(1 - near);
      if (rise > bump) {
        bump = rise;
        tone = curl.tone;
      }
    }
    const start = hairlineAt(AFRO_LINE, angleOf(d));
    // Grows out of the hairline gradually, so it is a ball and not a hat.
    const k = 0.5 * smoothstep(d.y, start - 0.05, start + 0.1) + 0.5 * smoothstep(d.y, start - 0.02, start + 0.6);
    const full = d.clone().multiply(shape).multiplyScalar(0.93 + 0.19 * bump);
    full.y += 0.012;
    full.z += 0.01;
    const tucked = d.clone().multiply(SCALP).multiplyScalar(0.9);
    // Rounded over at the edge, like the rim of a cushion.
    const p = tucked.lerp(full, k).add(CENTRE);
    return { p, shade: tone * lerp(0.4, 1.2, bump * bump) * lerp(0.65, 1, k) };
  });
}

function mohawk(hair: HairBuilder): void {
  hair.cap(SHORT_LINE, 0.0015, 0.6, 0.17);
  const rows = 19;
  for (let i = 0; i < rows; i++) {
    const t = i / (rows - 1);
    const a = lerp(1.06, -2.15, t);
    const tall = 0.05 + 0.034 * Math.sin(Math.PI * Math.min(1, t * 1.15 + 0.08));
    for (const column of [-1, 0, 1]) {
      const d = new THREE.Vector3(column * 0.1, Math.cos(a), -Math.sin(a) + column * column * 0.03).normalize();
      const n = normalAt(d);
      const way = n.clone().add(new THREE.Vector3(-column * 0.13 + hair.jitter() * 0.07, 0.12, 0.42 + hair.jitter() * 0.1)).normalize();
      const length = tall * (column === 0 ? 1 : 0.84) * (1 + hair.jitter() * 0.1);
      const root = above(d, -0.004);
      const path = [0, 0.2, 0.45, 0.72, 1].map((s) =>
        root.clone().addScaledVector(way, length * s).add(new THREE.Vector3(0, -0.12, 0.3).multiplyScalar(length * 0.5 * s * s)),
      );
      hair.lock({ path, up: path.map(() => new THREE.Vector3(1, 0, 0)), width: 0.0145, thick: 0.0085, shade: hair.shade(),
        taper: (s) => 1 - 0.93 * smoothstep(s, 0.45, 1) });
    }
  }
}

const STYLES: Record<HairStyle, (hair: HairBuilder) => void> = { short, spiky, long, ponytail, afro, mohawk };

const made = new Map<string, THREE.BufferGeometry>();

export function hairGeometry(style: HairStyle, fit: HairFit, headBone: number): THREE.BufferGeometry {
  const key = `${style}/${fit}/${headBone}`;
  let geometry = made.get(key);
  if (!geometry) {
    const hair = new HairBuilder(7);
    STYLES[style](hair);
    geometry = hair.build(fit, headBone);
    made.set(key, geometry);
  }
  return geometry;
}
