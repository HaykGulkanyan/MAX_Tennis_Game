/**
 * Where a scene's cast stands in its set. Rooms put the cast at the origin;
 * on a court they stand on the near side, with the net and the venue's
 * landmark behind them.
 */

import type { SetId } from './types';

const COURT_STAGE: [number, number, number] = [0, 0, -6.2];

export function stageOffset(set: SetId): [number, number, number] {
  return set.startsWith('court-') ? COURT_STAGE : [0, 0, 0];
}
