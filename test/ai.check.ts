/**
 * The computer opponent's footwork. The brief: it chases balls to its left as
 * well as to its right. Mirrored pairs of real shots are hit at a bot standing
 * in the middle, and what it does on the two sides is compared.
 */
import { createInitialSnapshot, step } from '../src/game/simulation';
import { AI_STYLES, createAi } from '../src/game/ai';
import type { AiStyle } from '../src/game/ai';
import { SURFACES, defaultConfig } from '../src/game/rules';
import type { ShotType, Surface } from '../src/game/rules';
import { EMPTY_INPUT } from '../src/game/types';
import type { Difficulty } from '../src/game/types';

let failures = 0;
function check(label: string, ok: boolean, detail = ''): void {
  if (!ok) failures++;
  console.log(`${ok ? 'ok   ' : 'FAIL '} ${label} ${detail}`);
}

type Shot = { x: number; z: number; charge: number; shot: ShotType };

/** Side 0 hits one shot to X side `sign`; how did the bot on side 1 deal with it? */
function chase(sign: number, level: Difficulty, surface: Surface, style: AiStyle, seed: number, shot: Shot) {
  const s = createInitialSnapshot(defaultConfig({ surface, shotError: false }), seed * 977 + 5);
  const bot = createAi(level, 1, style);
  s.match.phase = 'rally';
  s.players[0].position = { x: 0, y: 0, z: -11.5 };
  s.players[1].position = { x: 0, y: 0, z: 10.5 };
  s.ball = {
    ...s.ball, lastHitBy: 1, rallyHits: 3, bouncesSinceHit: 1,
    position: { x: 0, y: 1, z: -11 }, velocity: { x: 0, y: 0, z: -5 },
  };
  const hit = { ...EMPTY_INPUT, shoot: true, aimX: sign * shot.x, aimZ: shot.z, charge: shot.charge, shot: shot.shot };
  step(s, [hit, bot(s, 1)]);
  if (s.ball.lastHitBy !== 0) throw new Error('the test shot was not struck');
  let moved = 0;
  let returned = false;
  for (let i = 0; i < 240 && s.match.phase === 'rally' && !returned; i++) {
    returned = step(s, [EMPTY_INPUT, bot(s, 1)]).some((e) => e.type === 'hit' && e.side === 1);
    moved = Math.max(moved, sign * s.players[1].position.x);
  }
  return { moved, returned };
}

const SHOTS: Shot[] = [
  { x: 3, z: 9.5, charge: 0, shot: 'topspin' },
  { x: 3.8, z: 9, charge: 0.6, shot: 'topspin' },
  { x: 3.8, z: 8.5, charge: 1, shot: 'flat' },
  { x: 3.4, z: 7, charge: 0.3, shot: 'slice' },
];
/** The least share of these wide balls each level must get back, on either side. */
const LEAST: Record<Difficulty, number> = { easy: 0.5, medium: 0.88, hard: 0.97 };
const SEEDS = 16;
const share: Partial<Record<Difficulty, number>> = {};

for (const level of ['easy', 'medium', 'hard'] as Difficulty[]) {
  // Index 0: world +X, the human's left. Index 1: world -X, the human's right.
  const n = [0, 0];
  const moved = [0, 0];
  const returned = [0, 0];
  const rooted = [0, 0];
  for (const surface of SURFACES) for (const style of AI_STYLES) for (const shot of SHOTS) {
    for (let seed = 0; seed < SEEDS; seed++) {
      [1, -1].forEach((sign, k) => {
        const r = chase(sign, level, surface, style, seed, shot);
        n[k]++;
        moved[k] += r.moved;
        if (r.returned) returned[k]++;
        else if (r.moved < 0.3) rooted[k]++;
      });
    }
  }
  const run = moved.map((m, k) => m / n[k]);
  const back = returned.map((r, k) => r / n[k]);
  const still = rooted.map((r, k) => r / n[k]);
  const pct = (v: number[]): string => v.map((x) => `${(100 * x).toFixed(1)}%`).join(' / ');
  check(`${level}: runs as far to both sides`, Math.abs(run[0] - run[1]) < 0.25, `${run.map((m) => m.toFixed(2)).join(' / ')} m`);
  check(`${level}: returns as many from both sides`, Math.abs(back[0] - back[1]) < 0.05, pct(back));
  check(`${level}: chases wide balls on both sides`, Math.min(...back) >= LEAST[level], pct(back));
  check(`${level}: is not left standing`, Math.max(...still) < 0.04, pct(still));
  share[level] = (back[0] + back[1]) / 2;
}
check('easy misses more than hard', share.easy! < share.hard! - 0.1);

/** Different matches must not replay the same misreads, or a bias repeats for ever. */
const first = new Set<string>();
for (let seed = 0; seed < 8; seed++) {
  first.add(chase(1, 'medium', 'hard', 'all-round', seed, SHOTS[0]).moved.toFixed(3));
}
check('each match has its own misreads', first.size > 4, `${first.size} of 8 differ`);
const again = [0, 1].map(() => chase(-1, 'medium', 'hard', 'all-round', 3, SHOTS[0]).moved);
check('the same match plays out the same', again[0] === again[1]);

console.log(failures ? `${failures} AI CHECKS FAILED` : 'All AI checks passed.');
if (failures) process.exit(1);
