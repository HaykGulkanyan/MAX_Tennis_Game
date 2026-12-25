/**
 * Camera direction for the match's set pieces: the walk-on before the first
 * serve and the winner's shot after the last point. Pure functions of time, so
 * the scene only has to copy the answer into its camera.
 */

import type { PlayerSide } from '../game/types';

export type Point = readonly [number, number, number];
export type CameraPose = { eye: Point; look: Point; fov: number };

/** The walk-on's clock, advanced by the match scene and read by its cards. */
export const walkOn = { t: 0 };

/** When each part of the walk-on starts, in seconds. */
export const ENTRANCE = { you: 2.4, rival: 4.6, court: 6.8, end: 7.8 } as const;
export type EntrancePart = 'stadium' | 'you' | 'rival' | 'court';

export function entrancePart(t: number): EntrancePart {
  if (t < ENTRANCE.you) return 'stadium';
  if (t < ENTRANCE.rival) return 'you';
  return t < ENTRANCE.court ? 'rival' : 'court';
}

const mix = (a: Point, b: Point, k: number): Point => [
  a[0] + (b[0] - a[0]) * k,
  a[1] + (b[1] - a[1]) * k,
  a[2] + (b[2] - a[2]) * k,
];
export const ease = (k: number): number => {
  const c = Math.min(1, Math.max(0, k));
  return c * c * (3 - 2 * c);
};

/**
 * A slow push past a player, from the front. Side 0 faces +Z, side 1 faces -Z.
 * `flip` mirrors it, leaving the room for the card on the other side.
 */
function portrait(x: number, z: number, side: PlayerSide, k: number, flip: 1 | -1): CameraPose {
  const front = side === 0 ? 1 : -1;
  return {
    eye: [x + flip * front * (1.5 - 0.7 * k), 1.35 + 0.1 * k, z + front * (3.6 - 0.5 * k)],
    // Looking past the player leaves room beside them for the name card.
    look: [x - flip * front * 0.75, 1.15, z],
    fov: 36,
  };
}

/** The walk-on camera at `t` seconds. `players` are ground positions by side. */
export function entrancePose(
  t: number,
  side: PlayerSide,
  players: readonly [{ x: number; z: number }, { x: number; z: number }],
): CameraPose {
  const behind = side === 0 ? -1 : 1;
  const rival: PlayerSide = side === 0 ? 1 : 0;
  const part = entrancePart(t);
  if (part === 'stadium') {
    const k = ease(t / ENTRANCE.you);
    return { eye: mix([19, 14, behind * 25], [4, 8, behind * 21], k), look: mix([0, 2, 0], [0, 1, behind * -3], k), fov: 52 };
  }
  if (part === 'you') {
    return portrait(players[side].x, players[side].z, side, (t - ENTRANCE.you) / (ENTRANCE.rival - ENTRANCE.you), 1);
  }
  const k = Math.min(1, (t - ENTRANCE.rival) / (ENTRANCE.court - ENTRANCE.rival));
  return portrait(players[rival].x, players[rival].z, rival, k, -1);
}

/** The winner's shot: a slow arc in front of them that never stops drifting. */
export function finalePose(t: number, winner: { x: number; z: number }, side: PlayerSide): CameraPose {
  const front = side === 0 ? 1 : -1;
  const angle = 0.55 * Math.sin(t * 0.22 + 0.7);
  const back = 5.2 - 1.2 * ease(t / 5);
  return {
    eye: [winner.x + Math.sin(angle) * back, 1.5 + 0.5 * ease(t / 6), winner.z + front * Math.cos(angle) * back],
    look: [winner.x, 1.25, winner.z],
    fov: 42,
  };
}
