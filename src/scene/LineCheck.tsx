/**
 * The bird's-eye line check: after a close call the camera goes straight up
 * and looks down on the landing spot, the shot is played again slowly, and the
 * mark it left is drawn at its true size. The numbers are the simulation's own
 * (game/lineCall.ts), so this is the call itself, not a second opinion.
 */

import { forwardRef } from 'react';
import type React from 'react';
import * as THREE from 'three';

import { PHYSICS } from '../game/constants';
import { REVIEW } from '../game/lineCall';
import type { LineCall, Vec3 } from '../game/types';

/** The mark on the court. The parent places it, colours it and shows it. */
export const BallMark = forwardRef<THREE.Group>(function BallMark(_props, ref): React.ReactElement {
  const r = PHYSICS.ballRadius;
  return (
    <group ref={ref} visible={false}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]} renderOrder={3}>
        <circleGeometry args={[r, 40]} />
        <meshBasicMaterial color="#10190a" transparent opacity={0.55} depthWrite={false} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.032, 0]} renderOrder={4}>
        <ringGeometry args={[r - 0.018, r, 48]} />
        <meshBasicMaterial color="#ffffff" transparent depthWrite={false} />
      </mesh>
    </group>
  );
});

/** When the ball lands in the replay, in seconds from the start of the check. */
const LANDS = REVIEW.lead + 1.3;

export type ReviewView = {
  /** False for the first moment, while the match camera still follows the ball. */
  above: boolean;
  landed: boolean;
  /** Height of the camera over the court. */
  height: number;
};

/** The match cameras differ; from above there is only one view. */
export const REVIEW_FOV = 50;

export function reviewView(t: number, margin: number): ReviewView {
  const k = THREE.MathUtils.smoothstep(t, REVIEW.lead, LANDS + 0.3);
  // Close in, but never so close that the line is off the screen.
  const close = Math.max(3.4, (Math.abs(margin) + 0.7) / 0.34);
  return { above: t >= REVIEW.lead, landed: t >= LANDS, height: THREE.MathUtils.lerp(Math.max(8.5, close), close, k) };
}

/** Where the replayed ball is: along the recorded flight, then resting on its mark. */
export function reviewBall(t: number, flight: readonly Vec3[], call: LineCall, into: THREE.Vector3): void {
  const k = THREE.MathUtils.clamp((t - REVIEW.lead) / (LANDS - REVIEW.lead), 0, 1);
  const at = k * flight.length;
  const i = Math.min(flight.length - 1, Math.floor(at));
  const land = { x: call.x, y: PHYSICS.ballRadius, z: call.z };
  const a = flight[i] ?? land;
  const b = flight[i + 1] ?? land;
  const f = k >= 1 ? 1 : at - i;
  into.set(a.x + (b.x - a.x) * f, a.y + (b.y - a.y) * f, a.z + (b.z - a.z) * f);
  if (k >= 1) into.set(land.x, land.y, land.z);
}

/** How much of the flight before the bounce is kept, in drawn frames. */
export const FLIGHT_FRAMES = 32;
