/**
 * The player as a rigged, animated 3D model.
 *
 * The model is built in Blender from code (art/player/build_player.py) and
 * exported to public/models/player.glb with every look variant inside it: all
 * hair styles, every face, cap, headband, wristbands and sunglasses. This
 * component clones it per player, recolours its materials from the profile and
 * shows only the variants that profile picked.
 *
 * Max (public/models/max.glb, built by art/player/build_max.py from his
 * sculpt) is the other character. He has the same skeleton and animations but
 * his own fixed kit, so the only thing recoloured on him is the racket; every
 * option below that he lacks is simply skipped.
 *
 * Names are the contract with the Blender script: parts are found by object
 * name (Hair_short, Mouth_grin...) and recoloured by material name (Skin,
 * Shirt...). Rename something there and it must be renamed here.
 *
 * ANIMATION: the model runs its own mixer every frame. The game feeds it the
 * simulated player state through `drivePlayer(root, drive)` (stored on the
 * root's userData, no React re-render) and the model picks idle, run, swing
 * and celebration clips from that. With no drive at all, as in the Customize
 * preview, it just plays the idle loop.
 */

import { useEffect, useMemo, useRef } from 'react';
import type React from 'react';
import { useFrame } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';

import type { Avatar, FacialHair } from '../game/avatar';
import { RACKET_MODEL_INFO } from '../game/avatar';
import { DRACO_PATH } from './draco';

function modelUrl(character: Avatar['character']): string {
  return `${import.meta.env.BASE_URL}models/${character === 'custom' ? 'player' : character}.glb`;
}
// The guest characters are about 2 MB each, so they load only when picked.
useGLTF.preload(modelUrl('max'), DRACO_PATH);
useGLTF.preload(modelUrl('custom'), DRACO_PATH);

/* ------------------------------------------------------------------ *
 * The drive: what the game tells the model each frame.
 * ------------------------------------------------------------------ */

export type PlayerDrive = {
  /** World velocity on the ground, m/s. */
  vx: number;
  vz: number;
  /** The simulation's swing timer: jumps up when a shot is struck. */
  swingTimer: number;
  /** Ball offset to the player's racket side (+) or off side (-), metres. */
  ballSide: number;
  /** Ball height when the swing starts decides an overhead. */
  ballY: number;
  /** The ball is on its way to this player and they should get ready. */
  incoming: number;
  /** This player is about to serve. */
  serving: boolean;
  /** This player just won the point. */
  celebrating: boolean;
  /** Cutscenes: stand at ease, arms down, instead of the ready stance. */
  relaxed?: boolean;
  /** Cutscenes: this character is speaking, so the head moves a little. */
  talking?: boolean;
  /** Lost the match: head down. Used with `relaxed`. */
  dejected?: boolean;
  /** Cutscenes: indoors nobody holds a racket. */
  hideRacket?: boolean;
};

/** Hand the model this frame's state. Cheap: it is a field write. */
export function drivePlayer(root: THREE.Object3D, drive: PlayerDrive): void {
  root.userData.drive = drive;
}

/* ------------------------------------------------------------------ *
 * Looks
 * ------------------------------------------------------------------ */

const FACE_PARTS: Record<Avatar['face'], [string, string]> = {
  happy: ['Brows_neutral', 'Mouth_grin'],
  focused: ['Brows_focused', 'Mouth_line'],
  angry: ['Brows_angry', 'Mouth_frown'],
  surprised: ['Brows_raised', 'Mouth_O'],
  cool: ['Brows_neutral', 'Mouth_smirk'],
};

const HAIR_NODES: Record<Avatar['hairStyle'], string | null> = {
  none: null,
  short: 'Hair_short',
  spiky: 'Hair_spiky',
  long: 'Hair_long',
  ponytail: 'Hair_ponytail',
  afro: 'Hair_afro',
  mohawk: 'Hair_mohawk',
};

/** Every node that is a look option; whichever are not picked are hidden. */
const VARIANTS = new Set<string>([
  ...Object.values(FACE_PARTS).flat(),
  ...Object.values(HAIR_NODES).filter((n): n is string => n !== null),
  'Sunglasses',
  'Cap',
  'Headband',
  'Wristbands',
]);

function visibleVariants(avatar: Avatar): Set<string> {
  const show = new Set<string>(FACE_PARTS[avatar.face]);
  if (avatar.face === 'cool') show.add('Sunglasses');
  // A cap sits over the crown, so only hair that hangs below it still shows.
  const hair = HAIR_NODES[avatar.hairStyle];
  const hairUnderCap = avatar.accessory === 'cap' && avatar.hairStyle !== 'long' && avatar.hairStyle !== 'ponytail';
  if (hair && !hairUnderCap) show.add(hair);
  if (avatar.accessory === 'cap') show.add('Cap');
  if (avatar.accessory === 'headband') show.add('Headband');
  if (avatar.accessory === 'wristbands' || avatar.wristbands) show.add('Wristbands');
  return show;
}

/* ------------------------------------------------------------------ *
 * Parts added at runtime: the jacket, facial hair, racket head size.
 *
 * The model file has no jacket or facial hair, and there is no Blender on
 * hand to add them, so they are built here from the model's own data and
 * bound to its skeleton, which makes them follow every animation exactly.
 * All coordinates are the model's bind pose: metres, feet at y=0, facing -Z.
 * The face measurements below were read off the Skin vertices of player.glb.
 * ------------------------------------------------------------------ */

/** Ellipse of the jaw at a height: centre z, half depth, half width. */
const JAW: [y: number, cz: number, rz: number, rx: number][] = [
  [1.53, -0.012, 0.074, 0.062],
  [1.55, -0.031, 0.078, 0.062],
  [1.58, -0.026, 0.089, 0.072],
  [1.61, -0.012, 0.109, 0.102],
  [1.64, -0.012, 0.118, 0.111],
];

function jawAt(y: number): { cz: number; rz: number; rx: number } {
  let i = 0;
  while (i < JAW.length - 2 && y > JAW[i + 1][0]) i++;
  const [y0, cz0, rz0, rx0] = JAW[i];
  const [y1, cz1, rz1, rx1] = JAW[i + 1];
  const t = THREE.MathUtils.clamp((y - y0) / (y1 - y0), 0, 1);
  return { cz: cz0 + (cz1 - cz0) * t, rz: rz0 + (rz1 - rz0) * t, rx: rx0 + (rx1 - rx0) * t };
}

/**
 * Which parts of the face a style covers, as a mask over (height, angle from
 * the front in radians). The mouth sits at y 1.587-1.609, front and centre.
 */
const FACIAL_MASKS: Record<Exclude<FacialHair, 'none'>, (y: number, a: number) => boolean> = {
  stubble: (y, a) => y < 1.632 && (Math.abs(a) > 0.62 || y < 1.585) && Math.abs(a) < 1.9,
  beard: (y, a) => y < 1.632 && (Math.abs(a) > 0.62 || y < 1.585) && Math.abs(a) < 1.9,
  full: (y, a) => y < 1.632 && (Math.abs(a) > 0.62 || y < 1.585 || (y > 1.608 && y < 1.622)) && Math.abs(a) < 1.9,
  goatee: (y, a) => y < 1.587 && Math.abs(a) < 0.5,
  moustache: (y, a) => y > 1.607 && y < 1.623 && Math.abs(a) < 0.62,
};

function facialHairGeometry(style: Exclude<FacialHair, 'none'>, headBone: number): THREE.BufferGeometry {
  const mask = FACIAL_MASKS[style];
  const offset = style === 'stubble' ? 0.002 : style === 'moustache' ? 0.009 : 0.007;
  const rows = 26;
  const cols = 40;
  const y0 = style === 'moustache' ? 1.604 : 1.528;
  const y1 = style === 'moustache' ? 1.626 : 1.636;
  const positions: number[] = [];
  const point = (y: number, a: number): [number, number, number] => {
    const jaw = jawAt(y);
    // A beard has body: thicker at the chin than at the sideburns.
    const bulk = style === 'full' ? 0.006 * Math.cos(a / 2) : 0;
    // The lowest rows curl in under the chin instead of hanging straight
    // down like a skirt, which made beards read as a flat block.
    const curl = style === 'moustache' ? 1 : 0.72 + 0.28 * THREE.MathUtils.smoothstep(y, y0, y0 + 0.02);
    const rx = (jaw.rx + offset + bulk) * curl;
    const rz = (jaw.rz + offset + bulk) * curl;
    return [Math.sin(a) * rx, y, jaw.cz - Math.cos(a) * rz];
  };
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const ya = y0 + ((y1 - y0) * r) / rows;
      const yb = y0 + ((y1 - y0) * (r + 1)) / rows;
      const aa = -2 + (4 * c) / cols;
      const ab = -2 + (4 * (c + 1)) / cols;
      if (!mask((ya + yb) / 2, (aa + ab) / 2)) continue;
      const p00 = point(ya, aa);
      const p01 = point(ya, ab);
      const p10 = point(yb, aa);
      const p11 = point(yb, ab);
      positions.push(...p00, ...p10, ...p01, ...p01, ...p10, ...p11);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  const count = positions.length / 3;
  const skinIndex = new Uint16Array(count * 4);
  const skinWeight = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    skinIndex[i * 4] = headBone;
    skinWeight[i * 4] = 1;
  }
  geometry.setAttribute('skinIndex', new THREE.BufferAttribute(skinIndex, 4));
  geometry.setAttribute('skinWeight', new THREE.BufferAttribute(skinWeight, 4));
  geometry.computeVertexNormals();
  return geometry;
}

/** The jacket print: a zip down the front and a contrasting collar. */
function paintJacket(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = KIT_W;
  canvas.height = KIT_H;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, KIT_W, KIT_H);
    // Collar band where the torso starts, and cuffs at the end of the sleeves.
    ctx.fillStyle = '#c9ced8';
    ctx.fillRect(0, KIT_H * TORSO_TOP, KIT_W, KIT_H * 0.05);
    ctx.fillRect(0, KIT_H * 0.085, KIT_W, KIT_H * 0.015);
    // The zip, front centre (u = 0.5).
    ctx.fillStyle = '#9aa3b2';
    ctx.fillRect(KIT_W * 0.5 - 3, KIT_H * TORSO_TOP, 6, KIT_H);
    // Side stripes.
    ctx.fillStyle = '#e6e9ef';
    ctx.fillRect(KIT_W * 0.24, KIT_H * TORSO_TOP, 8, KIT_H);
    ctx.fillRect(KIT_W * 0.76 - 8, KIT_H * TORSO_TOP, 8, KIT_H);
  }
  return canvas;
}

type Extras = {
  jacket: THREE.SkinnedMesh | null;
  facial: Map<FacialHair, THREE.SkinnedMesh>;
  /** Racket frame and strings, with their original positions, for head size. */
  racket: { mesh: THREE.Mesh; original: Float32Array }[];
  chest: THREE.Object3D | null;
  head: THREE.Object3D | null;
};

function buildExtras(model: THREE.Object3D, materials: Map<string, THREE.MeshStandardMaterial>): Extras {
  const extras: Extras = { jacket: null, facial: new Map(), racket: [], chest: null, head: null };
  extras.chest = model.getObjectByName('chest') ?? null;
  extras.head = model.getObjectByName('head') ?? null;
  let shirt: THREE.SkinnedMesh | null = null;
  model.traverse((node) => {
    const mesh = node as THREE.SkinnedMesh;
    if (!mesh.isMesh) return;
    const name = (mesh.material as THREE.Material).name;
    if (name === 'Shirt' && mesh.isSkinnedMesh) shirt = mesh;
    if (name === 'RacketFrame' || name === 'Strings') {
      // Own copy: the loaded geometry is shared with every other clone.
      mesh.geometry = mesh.geometry.clone();
      const pos = mesh.geometry.getAttribute('position') as THREE.BufferAttribute;
      extras.racket.push({ mesh, original: new Float32Array(pos.array as ArrayLike<number>) });
    }
  });
  const shirtMesh = shirt as THREE.SkinnedMesh | null;
  if (!shirtMesh || !shirtMesh.parent) return extras;

  // Jacket: the shirt, inflated a little along its normals.
  const geometry = shirtMesh.geometry.clone();
  const pos = geometry.getAttribute('position') as THREE.BufferAttribute;
  const nor = geometry.getAttribute('normal') as THREE.BufferAttribute | undefined;
  if (nor) {
    for (let i = 0; i < pos.count; i++) {
      pos.setXYZ(i, pos.getX(i) + nor.getX(i) * 0.014, pos.getY(i) + nor.getY(i) * 0.014, pos.getZ(i) + nor.getZ(i) * 0.014);
    }
  }
  const jacketTex = new THREE.CanvasTexture(paintJacket());
  jacketTex.colorSpace = THREE.SRGBColorSpace;
  jacketTex.flipY = false;
  jacketTex.wrapS = THREE.RepeatWrapping;
  jacketTex.repeat.set(-1, 1);
  const jacketMat = new THREE.MeshStandardMaterial({ name: 'Jacket', map: jacketTex, roughness: 0.55 });
  materials.set('Jacket', jacketMat);
  const jacket = new THREE.SkinnedMesh(geometry, jacketMat);
  jacket.name = 'Jacket';
  jacket.castShadow = true;
  jacket.frustumCulled = false;
  shirtMesh.parent.add(jacket);
  jacket.bind(shirtMesh.skeleton, shirtMesh.bindMatrix);
  extras.jacket = jacket;

  // Facial hair, all bound to the head bone.
  const headIndex = shirtMesh.skeleton.bones.findIndex((b) => b.name === 'head');
  if (headIndex >= 0) {
    const hairMat = new THREE.MeshStandardMaterial({ name: 'FacialHair', roughness: 0.9, side: THREE.DoubleSide });
    const stubbleMat = new THREE.MeshStandardMaterial({
      name: 'Stubble',
      roughness: 1,
      transparent: true,
      opacity: 0.38,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    materials.set('FacialHair', hairMat);
    materials.set('Stubble', stubbleMat);
    for (const style of ['stubble', 'moustache', 'goatee', 'beard', 'full'] as const) {
      const mesh = new THREE.SkinnedMesh(facialHairGeometry(style, headIndex), style === 'stubble' ? stubbleMat : hairMat);
      mesh.name = `FacialHair_${style}`;
      mesh.frustumCulled = false;
      mesh.visible = false;
      shirtMesh.parent.add(mesh);
      mesh.bind(shirtMesh.skeleton, shirtMesh.bindMatrix);
      extras.facial.set(style, mesh);
    }
  }
  return extras;
}

/**
 * Racket head size: scale the frame and strings about the throat, blending to
 * no change at the throat itself so the head never comes away from the shaft.
 * In the bind pose the racket points along -Z with its throat near z = -0.10.
 */
function applyRacketHead(extras: Extras, scale: number): void {
  const pivot = new THREE.Vector3(0.776, 0.933, -0.1);
  for (const { mesh, original } of extras.racket) {
    const pos = mesh.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const x = original[i * 3];
      const y = original[i * 3 + 1];
      const z = original[i * 3 + 2];
      const w = THREE.MathUtils.clamp((pivot.z - z) / 0.1, 0, 1);
      const s = 1 + (scale - 1) * w;
      pos.setXYZ(i, pivot.x + (x - pivot.x) * s, pivot.y + (y - pivot.y) * s, pivot.z + (z - pivot.z) * s);
    }
    pos.needsUpdate = true;
  }
}

/* ------------------------------------------------------------------ *
 * Shirt print. The shirt's UVs wrap around the torso (see the Blender
 * script): front centre at u=0.5, back at u=0/1. Down the image, the top 10%
 * belongs to the sleeves (shoulder to cuff) and the rest is the torso, from
 * the shoulders down to the hem at the bottom edge. glTF UVs are not flipped,
 * so neither is the texture, and it is mirrored in u (repeat.x = -1) so text
 * reads the right way round.
 * ------------------------------------------------------------------ */

const KIT_W = 512;
const KIT_H = 320;
/** Where the torso starts, as a fraction down the image; above is sleeves. */
const TORSO_TOP = 0.1;
/** Middle of the chest, as a fraction down the image. */
const CHEST = 0.42;

function drawStar(ctx: CanvasRenderingContext2D, cx: number, cy: number, outer: number): void {
  const inner = outer * 0.45;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const radius = i % 2 === 0 ? outer : inner;
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    ctx.lineTo(cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius);
  }
  ctx.closePath();
  ctx.fill();
}

function paintShirt(shirt: string, avatar: Avatar): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = KIT_W;
  canvas.height = KIT_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  ctx.fillStyle = shirt;
  ctx.fillRect(0, 0, KIT_W, KIT_H);
  ctx.fillStyle = avatar.shirtAccent;
  ctx.strokeStyle = avatar.shirtAccent;
  const front = KIT_W * 0.5;
  const chestY = KIT_H * CHEST;

  switch (avatar.shirtDesign) {
    case 'stripes':
      for (let x = 0; x < KIT_W; x += 42) ctx.fillRect(x, 0, 15, KIT_H);
      break;
    case 'hoops':
      for (const y of [0.3, 0.52, 0.74]) ctx.fillRect(0, KIT_H * y, KIT_W, KIT_H * 0.08);
      break;
    case 'sash':
      ctx.lineWidth = 34;
      ctx.beginPath();
      ctx.moveTo(front - 80, KIT_H * TORSO_TOP);
      ctx.lineTo(front + 80, KIT_H * 0.98);
      ctx.stroke();
      break;
    case 'star':
      drawStar(ctx, front, chestY, 40);
      break;
    case 'number': {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const label = String(avatar.shirtNumber);
      ctx.font = 'bold 64px system-ui, sans-serif';
      ctx.fillText(label, front, chestY);
      // A bigger number on the back, as on a real kit. The back is the seam
      // at both edges of the image, so draw it on both.
      ctx.font = 'bold 110px system-ui, sans-serif';
      ctx.fillText(label, 0, chestY + 14);
      ctx.fillText(label, KIT_W, chestY + 14);
      break;
    }
    case 'plain':
      break;
  }

  // Trim in the accent colour: the sleeve cuffs and the hem.
  ctx.fillStyle = avatar.shirtAccent;
  ctx.fillRect(0, KIT_H * 0.072, KIT_W, KIT_H * 0.016);
  ctx.fillRect(0, KIT_H * 0.985, KIT_W, KIT_H * 0.015);
  return canvas;
}

/** One cell of string net; the strings' UVs tile it across the racket face. */
function stringTexture(): THREE.CanvasTexture {
  const size = 32;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, size, size);
    ctx.fillStyle = '#eef3f6';
    ctx.fillRect(0, 0, size, 4);
    ctx.fillRect(0, 0, 4, size);
  }
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** A shade darker, for eyebrows that match the hair. */
function darker(hex: string, amount: number): string {
  return `#${new THREE.Color(hex).multiplyScalar(1 - amount).getHexString()}`;
}

type Look = { color: string; avatar: Avatar };

function applyLook(
  model: THREE.Object3D,
  materials: Map<string, THREE.MeshStandardMaterial>,
  look: Look,
  extras: Extras | null,
) {
  const { avatar, color } = look;
  const set = (name: string, hex: string) => materials.get(name)?.color.set(hex);
  set('Skin', avatar.skin);
  set('Socks', avatar.socks);
  set('Grip', avatar.grip);
  set('Iris', avatar.eyes);
  set('FacialHair', darker(avatar.hairColor, 0.15));
  set('Stubble', darker(avatar.hairColor, 0.35));
  if (avatar.jacket) set('Jacket', avatar.jacket);
  const racketInfo = RACKET_MODEL_INFO[avatar.racketModel] ?? RACKET_MODEL_INFO.club;
  const frame = materials.get('RacketFrame');
  if (frame) {
    frame.metalness = racketInfo.metal;
    frame.roughness = racketInfo.rough;
  }
  if (extras) {
    if (extras.jacket) extras.jacket.visible = avatar.jacket !== '';
    extras.facial.forEach((mesh, style) => {
      mesh.visible = style === avatar.facialHair;
    });
    applyRacketHead(extras, racketInfo.head);
  }
  // Height scales the whole body; build widens it.
  const tall = 1 + 0.08 * avatar.height;
  const wide = 1 + 0.1 * avatar.build;
  model.scale.set(tall * wide, tall, tall * wide);
  set('Shorts', avatar.shorts);
  set('Shoes', avatar.shoes);
  // White shoes get a grey sole so the two parts still read separately.
  set('Sole', avatar.shoes.toLowerCase() === '#f4f7fa' ? '#c9ced8' : '#f4f7fa');
  set('Hair', avatar.hairColor);
  set('Brow', avatar.hairStyle === 'none' ? '#2a1d14' : darker(avatar.hairColor, 0.25));
  set('Accent', avatar.shirtAccent);
  set('RacketFrame', avatar.racket);

  const shirt = materials.get('Shirt');
  if (shirt) {
    shirt.map?.dispose();
    const t = new THREE.CanvasTexture(paintShirt(color, avatar));
    t.colorSpace = THREE.SRGBColorSpace;
    t.flipY = false;
    t.wrapS = THREE.RepeatWrapping;
    t.repeat.set(-1, 1);
    t.anisotropy = 4;
    shirt.map = t;
    shirt.color.set('#ffffff');
    shirt.needsUpdate = true;
  }

  // Multi-material parts load as a group named after the part, with one
  // child mesh per material; toggling the exact name toggles the whole part.
  const show = visibleVariants(avatar);
  model.traverse((node) => {
    if (VARIANTS.has(node.name)) node.visible = show.has(node.name);
  });
}

/* ------------------------------------------------------------------ *
 * Animation
 * ------------------------------------------------------------------ */

/**
 * Where each swing clip is started. The simulation strikes the ball on the
 * same tick the swing begins, so the clips start just before their contact
 * frame (0.15s) instead of at the top of the backswing; the backswing is
 * shown beforehand by the "ready" blend while the ball is incoming.
 */
const SWING_START: Record<string, number> = { Forehand: 0.07, Backhand: 0.07, Serve: 0.06 };
/** How long a one-shot keeps the stage before handing back to movement. */
const SWING_HOLD: Record<string, number> = { Forehand: 0.62, Backhand: 0.62, Serve: 0.72, Cheer: 1.5 };
/** Above this ball height a groundstroke becomes an overhead. */
const OVERHEAD_HEIGHT = 1.9;

/** One bone of the at-ease pose. */
type EaseBone = { bone: THREE.Object3D; quaternion: THREE.Quaternion; position: THREE.Vector3 };

/**
 * The at-ease pose, worked out from the bind pose (standing straight, arms
 * out): the same stance with the arms brought down to the sides.
 */
function easePose(model: THREE.Object3D): EaseBone[] {
  const bones: THREE.Object3D[] = [];
  model.traverse((n) => {
    if ((n as THREE.Bone).isBone) bones.push(n);
  });
  const rest = bones.map((b) => b.quaternion.clone());
  const at = (name: string) => bones.find((b) => b.name === THREE.PropertyBinding.sanitizeNodeName(name));
  const from = new THREE.Vector3();
  const to = new THREE.Vector3();
  /** Turn a bone so that its child lies in this direction. */
  const aim = (name: string, child: string, dir: THREE.Vector3) => {
    const bone = at(name);
    const end = at(child);
    if (!bone?.parent || !end) return;
    model.updateMatrixWorld(true);
    const now = end.getWorldPosition(to).sub(bone.getWorldPosition(from)).normalize();
    const world = new THREE.Quaternion()
      .setFromUnitVectors(now, dir.normalize())
      .multiply(bone.getWorldQuaternion(new THREE.Quaternion()));
    bone.quaternion.copy(bone.parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(world));
  };
  for (const side of ['L', 'R']) {
    const hand = at(`hand.${side}`);
    if (!hand) continue;
    model.updateMatrixWorld(true);
    const out = Math.sign(hand.getWorldPosition(new THREE.Vector3()).x) || 1;
    aim(`upper_arm.${side}`, `forearm.${side}`, new THREE.Vector3(out * 0.2, -1, 0.04));
    aim(`forearm.${side}`, `hand.${side}`, new THREE.Vector3(out * 0.1, -1, -0.28));
  }
  const pose = bones.map((bone) => ({ bone, quaternion: bone.quaternion.clone(), position: bone.position.clone() }));
  bones.forEach((b, i) => b.quaternion.copy(rest[i]));
  model.updateMatrixWorld(true);
  return pose;
}

type Rig = {
  /** The at-ease pose, and the parts moved on top of it. */
  ease: EaseBone[];
  chest: THREE.Object3D | null;
  head: THREE.Object3D | null;
  racket: THREE.Object3D | null;
  mixer: THREE.AnimationMixer;
  idle: THREE.AnimationAction;
  run: THREE.AnimationAction;
  prepForehand: THREE.AnimationAction;
  prepBackhand: THREE.AnimationAction;
  oneShots: Record<string, THREE.AnimationAction>;
};

function buildRig(model: THREE.Object3D, clips: THREE.AnimationClip[]): Rig {
  // Before any clip plays, while the bones are still in the bind pose.
  const ease = easePose(model);
  const mixer = new THREE.AnimationMixer(model);
  const clip = (name: string) => {
    const found = THREE.AnimationClip.findByName(clips, name);
    if (!found) throw new Error(`player.glb is missing the ${name} animation`);
    return found;
  };
  const loop = (name: string) => {
    const a = mixer.clipAction(clip(name));
    a.play();
    a.weight = 0;
    return a;
  };
  /** A clip frozen on its first frame: the wound-up backswing. */
  const pose = (name: string) => {
    const a = mixer.clipAction(clip(name).clone());
    a.play();
    a.paused = true;
    a.time = 0;
    a.weight = 0;
    return a;
  };
  const once = (name: string) => {
    const a = mixer.clipAction(clip(name));
    a.setLoop(THREE.LoopOnce, 1);
    a.clampWhenFinished = true;
    a.weight = 0;
    return a;
  };
  const idle = loop('Idle');
  idle.weight = 1;
  return {
    ease,
    chest: model.getObjectByName('chest') ?? null,
    head: model.getObjectByName('head') ?? null,
    racket: model.getObjectByName('Racket') ?? null,
    mixer,
    idle,
    run: loop('Run'),
    prepForehand: pose('Forehand'),
    prepBackhand: pose('Backhand'),
    oneShots: {
      Forehand: once('Forehand'),
      Backhand: once('Backhand'),
      Serve: once('Serve'),
      Cheer: once('Cheer'),
    },
  };
}

function approach(current: number, target: number, rate: number, dt: number): number {
  return current + (target - current) * (1 - Math.exp(-rate * dt));
}

function wrapAngle(a: number): number {
  return Math.atan2(Math.sin(a), Math.cos(a));
}

/* ------------------------------------------------------------------ *
 * The component
 * ------------------------------------------------------------------ */

type Props = {
  color: string;
  avatar: Avatar;
  /** The yaw the parent already applied, so running can turn relative to it. */
  baseYaw: number;
};

export function PlayerModel({ color, avatar, baseYaw }: Props): React.ReactElement {
  const gltf = useGLTF(modelUrl(avatar.character), DRACO_PATH);
  const turn = useRef<THREE.Group>(null);

  // One deep clone per player: its own skeleton and its own materials.
  const { model, materials, extras } = useMemo(() => {
    const model = cloneSkinned(gltf.scene);
    const materials = new Map<string, THREE.MeshStandardMaterial>();
    const strings = stringTexture();
    model.traverse((node) => {
      const mesh = node as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.castShadow = true;
      // Animated bodies leave their bind-pose bounds; culling them by those
      // bounds makes limbs blink out at the screen edge. Two players: cheap.
      mesh.frustumCulled = false;
      const source = mesh.material as THREE.MeshStandardMaterial;
      let material = materials.get(source.name);
      if (!material) {
        material = source.clone();
        materials.set(source.name, material);
        if (source.name === 'Strings') {
          material.map = strings;
          material.color.set('#ffffff');
          material.transparent = false;
          material.alphaTest = 0.5;
          material.side = THREE.DoubleSide;
          mesh.castShadow = false;
        }
      }
      mesh.material = material;
    });
    // The build-your-own model gets the runtime parts; Max has his own kit.
    const extras = avatar.character === 'custom' ? buildExtras(model, materials) : null;
    return { model, materials, extras };
    // The character picks the file, so gltf.scene changes with it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gltf.scene]);

  const rig = useMemo(() => buildRig(model, gltf.animations), [model, gltf.animations]);

  // Start the always-on layers here, not only in buildRig: the cleanup below
  // stops every action, and React may unmount and remount the same rig (it
  // always does once in development, under StrictMode). Without restarting
  // them the model would stand frozen in its bind pose, a T-pose.
  useEffect(() => {
    for (const action of [rig.idle, rig.run]) action.play();
    for (const action of [rig.prepForehand, rig.prepBackhand]) {
      action.play();
      action.paused = true;
      action.time = 0;
    }
    return () => {
      rig.mixer.stopAllAction();
    };
  }, [rig]);

  useEffect(() => {
    applyLook(model, materials, { color, avatar }, extras);
  }, [model, materials, color, avatar, extras]);

  // Geometry made here for the custom model (jacket, facial hair, the cloned
  // racket) belongs to this clone alone; the file's own is shared and kept.
  useEffect(
    () => () => {
      if (!extras) return;
      extras.jacket?.geometry.dispose();
      extras.facial.forEach((mesh) => mesh.geometry.dispose());
      extras.racket.forEach(({ mesh }) => mesh.geometry.dispose());
    },
    [extras],
  );

  useEffect(
    () => () => {
      materials.forEach((m) => {
        // Only textures painted here (shirt print, strings). A model's own
        // texture, like Max's, is shared with the cached file and other clones.
        if (m.map instanceof THREE.CanvasTexture) m.map.dispose();
        m.dispose();
      });
    },
    [materials],
  );

  // A new model (switching character) means a new mixer: drop any swing or
  // celebration that belonged to the old one.
  useEffect(() => {
    anim.current.shot = null;
    anim.current.shotW = 0;
    // Fresh bones carry no body scale yet.
    bodyScale.current = { chest: 1, head: 1 };
  }, [rig]);

  /** The torso and head factors last applied on top of the animation. */
  const bodyScale = useRef({ chest: 1, head: 1 });

  /** Animation state that lives across frames but never needs a render. */
  const anim = useRef({
    runW: 0,
    prepW: 0,
    prepForehand: 1,
    yaw: 0,
    lastSwing: 0,
    wasServing: false,
    wasCelebrating: false,
    shot: null as THREE.AnimationAction | null,
    shotLeft: 0,
    shotW: 0,
    /** How far the at-ease pose is blended in; null until the first drive. */
    easeW: null as number | null,
    time: 0,
  });

  /** Play a one-shot clip (a swing or the celebration) from `at` seconds. */
  const startShot = (name: string, at: number) => {
    const s = anim.current;
    const action = rig.oneShots[name];
    if (s.shot && s.shot !== action) s.shot.weight = 0;
    action.reset();
    action.time = at;
    action.play();
    s.shot = action;
    s.shotLeft = SWING_HOLD[name];
    // Strike instantly: a fade-in would smear the contact frame. The
    // celebration eases in instead.
    if (name !== 'Cheer') s.shotW = 1;
  };

  useFrame((_, rawDelta) => {
    const delta = Math.min(rawDelta, 0.1);
    const s = anim.current;
    const root = turn.current?.parent;
    const drive = root?.userData.drive as PlayerDrive | undefined;

    if (drive) {
      // A new swing: the timer jumped up since last frame.
      if (drive.swingTimer > s.lastSwing + 0.05) {
        const name =
          s.wasServing || drive.ballY > OVERHEAD_HEIGHT ? 'Serve' : drive.ballSide >= 0 ? 'Forehand' : 'Backhand';
        startShot(name, SWING_START[name]);
      }
      s.lastSwing = drive.swingTimer;
      s.wasServing = drive.serving;

      if (drive.celebrating && !s.wasCelebrating && !s.shot) startShot('Cheer', 0);
      s.wasCelebrating = drive.celebrating;
    }

    // One-shot weight: in fast, held, then handed back to movement.
    if (s.shot) {
      s.shotLeft -= delta;
      const target = s.shotLeft > 0.18 ? 1 : 0;
      s.shotW = approach(s.shotW, target, target ? 14 : 10, delta);
      if (s.shotLeft <= 0 && s.shotW < 0.02) {
        s.shot.stop();
        s.shot.weight = 0;
        s.shot = null;
        s.shotW = 0;
      }
    }

    const vx = drive?.vx ?? 0;
    const vz = drive?.vz ?? 0;
    const speed = Math.hypot(vx, vz);
    s.runW = approach(s.runW, THREE.MathUtils.smoothstep(speed, 0.35, 2.2), 10, delta);

    // Get ready while the ball comes: wind up on the side it is coming to.
    const incoming = drive ? drive.incoming : 0;
    s.prepW = approach(s.prepW, s.shot ? 0 : incoming * 0.85, 7, delta);
    if (drive) s.prepForehand = approach(s.prepForehand, drive.ballSide >= 0 ? 1 : 0, 8, delta);

    // Turn toward where we run; face the net to hit, wait and celebrate.
    let targetYaw = 0;
    let runDirection = 1;
    if (speed > 0.6 && !s.shot && s.prepW < 0.5) {
      targetYaw = wrapAngle(Math.atan2(-vx, -vz) - baseYaw);
      // Running backwards: keep facing the net and backpedal instead.
      if (Math.abs(targetYaw) > 2.1) {
        targetYaw = wrapAngle(targetYaw + Math.PI);
        runDirection = -1;
      }
      // Sidesteps over short distances stay mostly square to the net.
      targetYaw *= THREE.MathUtils.smoothstep(speed, 0.6, 3.5);
    }
    s.yaw += wrapAngle(targetYaw - s.yaw) * (1 - Math.exp(-(s.shot ? 20 : 9) * delta));
    if (turn.current) turn.current.rotation.y = s.yaw;

    // Weights always sum to one, so the mixer never blends toward the T-pose.
    const base = 1 - s.shotW;
    const prep = base * s.prepW;
    const move = base - prep;
    rig.idle.weight = move * (1 - s.runW);
    rig.run.weight = move * s.runW;
    rig.run.timeScale = runDirection * THREE.MathUtils.clamp(speed / 4.2, 0.7, 1.7);
    rig.prepForehand.weight = prep * s.prepForehand;
    rig.prepBackhand.weight = prep * (1 - s.prepForehand);
    if (s.shot) s.shot.weight = s.shotW;

    // Torso and head size are applied on top of the animation. Undo last
    // frame's factors first: when a clip writes the bone's scale this is
    // overwritten anyway, but when nothing writes it (all weights zero, as in
    // a still preview) multiplying again every frame would compound forever.
    const applied = bodyScale.current;
    if (extras) {
      extras.chest?.scale.divideScalar(applied.chest);
      extras.head?.scale.divideScalar(applied.head);
    }

    rig.mixer.update(delta);

    // At ease, for cutscenes: blended over the clips, giving way to a cheer.
    if (drive) {
      if (rig.racket) rig.racket.visible = !drive.hideRacket;
      const ease = drive.relaxed && !s.shot ? 1 : 0;
      s.easeW = s.easeW === null ? ease : approach(s.easeW, ease, 7, delta);
      if (s.easeW > 0.001) {
        for (const e of rig.ease) {
          e.bone.quaternion.slerp(e.quaternion, s.easeW);
          e.bone.position.lerp(e.position, s.easeW);
        }
        s.time += delta;
        rig.chest?.rotateX(Math.sin(s.time * 1.7) * 0.014 * s.easeW);
        if (drive.dejected) {
          rig.chest?.rotateX(-0.16 * s.easeW);
          rig.head?.rotateX(-0.5 * s.easeW);
        }
        if (drive.talking) rig.head?.rotateX((Math.sin(s.time * 5.2) + Math.sin(s.time * 3.1)) * 0.025 * s.easeW);
      }
    }

    // The head inherits the chest's scale through the neck, so it is divided
    // back out.
    if (extras) {
      const upper = 1 + 0.08 * avatar.upper;
      const head = (1 + 0.1 * avatar.headSize) / upper;
      extras.chest?.scale.multiplyScalar(upper);
      extras.head?.scale.multiplyScalar(head);
      applied.chest = upper;
      applied.head = head;
    }
  });

  return (
    <group ref={turn}>
      <primitive object={model} />
    </group>
  );
}
