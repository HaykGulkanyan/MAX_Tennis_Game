/**
 * Line calls: where a ball landed against the lines, and whether it was in.
 *
 * One rule for every shot, serves included, and the one a player can check by
 * eye from above: if any part of the ball is over any part of the line, it is
 * in. The bird's-eye check draws exactly these numbers, so what it shows and
 * what the umpire called can never disagree.
 */

import { COURT, PHYSICS } from './constants';
import type { LineCall, PlayerSide } from './types';

/** How far past the middle of a line the ball's centre may be and still touch it. */
export const LINE_REACH = COURT.lineWidth / 2 + PHYSICS.ballRadius;

/** Pick the line the ball was furthest past (or closest to, when it was in). */
function judge(x: number, z: number, serve: boolean, past: [LineCall['line'], number][]): LineCall {
  const [line, margin] = past.reduce((a, b) => (b[1] > a[1] ? b : a));
  return { x, z, serve, line, margin, out: margin > 0 };
}

/** A ball landing in a rally, against the singles court. */
export function callRally(x: number, z: number): LineCall {
  return judge(x, z, false, [
    ['sideline', Math.abs(x) - COURT.halfWidth - LINE_REACH],
    ['baseline', Math.abs(z) - COURT.halfLength - LINE_REACH],
  ]);
}

/** A serve, against the box diagonally across. `boxHalf` is that box's X side. */
export function callServe(x: number, z: number, server: PlayerSide, boxHalf: number): LineCall {
  const depth = server === 0 ? z : -z;
  const along = boxHalf * x;
  const call = judge(x, z, true, [
    ['service line', depth - COURT.serviceLine - LINE_REACH],
    ['sideline', along - COURT.halfWidth - LINE_REACH],
    ['centre line', -along - LINE_REACH],
  ]);
  // It came down on the server's own side of the net.
  return depth > 0 ? call : { ...call, out: true, margin: Math.max(call.margin, 1) };
}

/** Balls this near a line get the bird's-eye check by themselves. Metres. */
const CLOSE_RALLY = 0.16;
const CLOSE_SERVE = 0.08;
const CLOSE_IN = 0.08;

export function isClose(call: LineCall): boolean {
  if (!call.out) return call.margin > -CLOSE_IN;
  return call.margin < (call.serve ? CLOSE_SERVE : CLOSE_RALLY);
}

/** The check's length: a moment to see the ball land, then the view from above. */
export const REVIEW = { lead: 0.5, total: 3.6 } as const;
