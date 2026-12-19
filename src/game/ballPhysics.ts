/**
 * How spin and the court surface change the ball's flight and bounce.
 *
 * Shared by the simulation (which moves the ball) and the AI (which predicts
 * where it will go). They must agree exactly: if the AI's model of a topspin
 * bounce differs from the simulation's, it runs to the wrong spot every time.
 */

import { PHYSICS } from './constants';
import { SURFACE_INFO } from './rules';
import type { Surface } from './rules';

/**
 * Effective gravity for a ball with this spin. Topspin's Magnus force pushes
 * the ball down (it dives), backspin holds it up (it floats). Always negative.
 */
export function gravityFor(spin: number): number {
  const s = Math.max(-1, Math.min(1, spin));
  return PHYSICS.gravity * (1 + 0.32 * s);
}

/**
 * What a bounce keeps, for this surface and spin. Topspin kicks up and
 * forward; backspin checks up and stays low, which is what makes a drop shot
 * die and a slice skid.
 */
export function bounceFor(surface: Surface, spin: number): { restitution: number; friction: number } {
  const info = SURFACE_INFO[surface] ?? SURFACE_INFO.hard;
  const s = Math.max(-1, Math.min(1, spin));
  const restitution = info.restitution * (1 + 0.14 * s);
  const friction = Math.min(0.97, info.friction + 0.05 * s);
  return { restitution, friction };
}

/** Spin left after a bounce: the court takes most of it. */
export const SPIN_AFTER_BOUNCE = 0.4;
