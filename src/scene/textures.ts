/**
 * Small textures drawn in code: the grain and wear of a court, and the mesh of
 * the net. They only lighten and darken, so the venue's own colours stay in
 * charge. Drawn once each and shared.
 */

import * as THREE from 'three';

import type { Surface } from '../game/rules';

function canvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D | null] {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  return [c, c.getContext('2d')];
}

/** Steady pseudo-random numbers, so a court looks the same on every visit. */
function noise(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a * 1664525 + 1013904223) >>> 0;
    return a / 4294967296;
  };
}

const grains = new Map<Surface, THREE.Texture>();

/** Close-up grain, tiled over the whole playfield. */
export function grainTexture(surface: Surface): THREE.Texture {
  const known = grains.get(surface);
  if (known) return known;
  const size = 256;
  const [c, ctx] = canvas(size, size);
  if (ctx) {
    const random = noise(surface.length * 7919);
    ctx.fillStyle = '#ececec';
    ctx.fillRect(0, 0, size, size);
    const marks = surface === 'grass' ? 5200 : surface === 'clay' ? 3600 : 2600;
    for (let i = 0; i < marks; i++) {
      const v = Math.round(random() < 0.5 ? 200 + random() * 30 : 240 + random() * 15);
      ctx.fillStyle = `rgba(${v},${v},${v},${surface === 'hard' ? 0.45 : 0.7})`;
      const x = random() * size;
      const y = random() * size;
      // Blades of grass, specks of clay, fine grit on a hard court.
      if (surface === 'grass') ctx.fillRect(x, y, 1, 3 + random() * 6);
      else if (surface === 'clay') ctx.fillRect(x, y, 1 + random() * 2.4, 1 + random() * 1.6);
      else ctx.fillRect(x, y, 1.2, 1.2);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  grains.set(surface, t);
  return t;
}

/** The same grain, repeated to a real size on a plane of these metres. */
export function grainFor(surface: Surface, width: number, length: number): THREE.Texture {
  const t = grainTexture(surface).clone();
  t.repeat.set(width / 2.4, length / 2.4);
  t.needsUpdate = true;
  return t;
}

let worn: THREE.Texture | null = null;

/** Where feet have been: soft worn patches along both baselines, see-through elsewhere. */
export function wearTexture(): THREE.Texture {
  if (worn) return worn;
  const [c, ctx] = canvas(256, 768);
  if (ctx) {
    const random = noise(4241);
    for (const end of [0.09, 0.91]) {
      for (let i = 0; i < 46; i++) {
        const x = 128 + (random() + random() + random() - 1.5) * 58;
        const y = 768 * end + (random() - 0.5) * 44;
        const r = 12 + random() * 22;
        const g = ctx.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, 'rgba(255,255,255,0.13)');
        g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g;
        ctx.fillRect(x - r, y - r, r * 2, r * 2);
      }
    }
  }
  worn = new THREE.CanvasTexture(c);
  worn.colorSpace = THREE.SRGBColorSpace;
  return worn;
}

let mesh: THREE.Texture | null = null;

/** One square of the net. */
export function netTexture(width: number, height: number): THREE.Texture {
  if (!mesh) {
    const [c, ctx] = canvas(64, 64);
    if (ctx) {
      ctx.fillStyle = 'rgba(255,255,255,0.34)';
      ctx.fillRect(0, 0, 64, 64);
      ctx.fillStyle = 'rgba(255,255,255,1)';
      ctx.fillRect(0, 0, 64, 9);
      ctx.fillRect(0, 0, 9, 64);
    }
    mesh = new THREE.CanvasTexture(c);
    mesh.wrapS = mesh.wrapT = THREE.RepeatWrapping;
    mesh.anisotropy = 8;
    mesh.repeat.set(Math.round(width / 0.11), Math.round(height / 0.11));
  }
  return mesh;
}
