/** What the next point can decide: the match, the set, or a break of serve. */

import type { MatchFormat } from './rules';
import { wonGame, wonSet, wonTiebreak } from './tennisScore';
import type { MatchState, PlayerSide } from './types';

export type Pressure = { kind: 'match' | 'set' | 'break'; side: PlayerSide };

type Score = Pick<MatchState, 'scores' | 'games' | 'sets' | 'tiebreak' | 'server' | 'winner'>;

const bump = (pair: readonly [number, number], side: PlayerSide): [number, number] =>
  side === 0 ? [pair[0] + 1, pair[1]] : [pair[0], pair[1] + 1];

function stake(m: Score, format: MatchFormat, side: PlayerSide): Pressure | null {
  const points = bump(m.scores, side);
  const game = m.tiebreak ? wonTiebreak(points, side, format.tiebreakPoints) : wonGame(points, side);
  if (!game) return null;
  if (m.tiebreak || wonSet(bump(m.games, side), side, format)) {
    return { kind: (m.sets?.[side] ?? 0) + 1 >= format.setsToWin ? 'match' : 'set', side };
  }
  return side === m.server ? null : { kind: 'break', side };
}

const WEIGHT = { match: 3, set: 2, break: 1 } as const;

/** The biggest thing the next point can decide, or null for an ordinary point. */
export function pressurePoint(m: Score, format: MatchFormat): Pressure | null {
  if (m.winner !== null) return null;
  const a = stake(m, format, 0);
  const b = stake(m, format, 1);
  if (a && b) return WEIGHT[a.kind] >= WEIGHT[b.kind] ? a : b;
  return a ?? b;
}
