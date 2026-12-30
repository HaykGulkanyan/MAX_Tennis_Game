/**
 * Line calls. The brief: a ball that touches the line is in, one that does not
 * is out, at any speed. Every landing in whole AI matches is compared with the
 * true point of contact, worked out here separately with tiny time steps.
 */
import { createInitialSnapshot, skipReview, startReview, step } from '../src/game/simulation';
import { createAi } from '../src/game/ai';
import { gravityFor } from '../src/game/ballPhysics';
import { LINE_REACH, REVIEW, callRally, callServe } from '../src/game/lineCall';
import { COURT, PHYSICS, TICK } from '../src/game/constants';
import { EMPTY_INPUT } from '../src/game/types';
import type { GameSnapshot } from '../src/game/types';

let failures = 0;
function check(label: string, ok: boolean, detail = ''): void {
  if (!ok) failures++;
  console.log(`${ok ? 'ok   ' : 'FAIL '} ${label} ${detail}`);
}

const W = COURT.halfWidth;
const L = COURT.halfLength;
check('middle of the court is in', !callRally(0, 5).out);
check('ball just touching the sideline is in', !callRally(W + LINE_REACH - 0.001, 3).out);
check('ball just missing the sideline is out', callRally(W + LINE_REACH + 0.001, 3).out);
check('ball just touching the baseline is in', !callRally(-2, -(L + LINE_REACH - 0.001)).out);
check('ball just missing the baseline is out', callRally(-2, -(L + LINE_REACH + 0.001)).out);
check('out by 6 cm says 6 cm', Math.abs(callRally(W + LINE_REACH + 0.06, 0).margin - 0.06) < 1e-9);
check('serve on the service line is in', !callServe(2, COURT.serviceLine + 0.1, 0, 1).out);
check('serve in the wrong box is out', callServe(-2, 4, 0, 1).out);
check('serve touching the centre line is in', !callServe(-0.1, 4, 0, 1).out);
check('serve from the far side is judged the same', !callServe(-2, -(COURT.serviceLine + 0.1), 1, -1).out);

/** A ball in flight, aimed to land at exactly (x, z). */
function flying(x: number, z: number, speed: number): GameSnapshot {
  const s = createInitialSnapshot(undefined, 7);
  s.match.phase = 'rally';
  s.players[1].position.x = -20;
  const t = 0.31;
  s.ball = {
    ...s.ball,
    lastHitBy: 0, isServe: false, rallyHits: 3, dead: false, spin: 0, bouncesSinceHit: 0,
    position: { x, y: 0, z: z - speed * t },
    velocity: { x: 0, y: 0, z: speed },
  };
  // Same steps as the game, backwards: choose the height that lands on time.
  const g = gravityFor(0);
  let y = 0;
  let v = 0;
  let travel = 0;
  let vz = speed;
  const drag = 1 - PHYSICS.airDrag * TICK;
  for (let n = 0; n < Math.floor(t / TICK); n++) {
    v += g * TICK; y += v * TICK; vz *= drag; travel += vz * TICK;
  }
  const part = 0.5;
  v += g * TICK; vz *= drag;
  y += v * TICK * part; travel += vz * TICK * part;
  s.ball.position.y = PHYSICS.ballRadius - y;
  s.ball.position.z = z - travel;
  return s;
}
let worst = 0;
let bad = 0;
for (const speed of [8, 14, 20, 26, 32]) {
  for (const [gap, out] of [[-0.02, false], [0.02, true]] as const) {
    const s = flying(1, L + LINE_REACH + gap, speed);
    for (let i = 0; i < 60 && !s.call; i++) step(s, [EMPTY_INPUT, EMPTY_INPUT]);
    if (!s.call || s.call.out !== out) bad++;
    else worst = Math.max(worst, Math.abs(s.call.margin - gap));
  }
}
check('2 cm in and 2 cm out are told apart at every speed', bad === 0, `worst error ${(worst * 1000).toFixed(2)} mm`);

let landings = 0;
let wrong = 0;
let points = 0;
let reviews = 0;
let shown = 0;
let faults = 0;
for (let m = 0; m < 24; m++) {
  const s = createInitialSnapshot(undefined, m * 7919 + 1);
  const a = createAi('hard', 0);
  const b = createAi('hard', 1);
  for (let i = 0; i < 60 * 900 && s.match.phase !== 'match-over'; i++) {
    const before = structuredClone(s.ball);
    const wasReview = s.review;
    const ev = step(s, [a(s, 0), b(s, 1)]);
    for (const e of ev) {
      if (e.type === 'score') points++;
      if (e.type === 'fault') faults++;
      const hit = ev.some((x) => x.type === 'hit' || x.type === 'net');
      if (e.type === 'bounce' && before.bouncesSinceHit === 0 && !hit && s.call && !before.isServe) {
        // Straight line between the ticks, in fine steps, to the first touch.
        const drag = 1 - PHYSICS.airDrag * TICK;
        const vy = before.velocity.y + gravityFor(before.spin) * TICK;
        let x = before.position.x; let y = before.position.y; let z = before.position.z;
        for (let k = 0; k < 2000 && y > PHYSICS.ballRadius; k++) {
          x += (before.velocity.x * drag * TICK) / 2000;
          z += (before.velocity.z * drag * TICK) / 2000;
          y += (vy * TICK) / 2000;
        }
        landings++;
        if (callRally(x, z).out !== s.call.out && Math.abs(s.call.margin) > 0.001) wrong++;
      }
    }
    if (s.review && !wasReview) { reviews++; if (s.call) shown++; }
  }
}
check('every call in 24 matches agrees with the true landing', wrong === 0 && landings > 1000, `${landings} landings, ${wrong} wrong`);
check('a check always has a landing to show', shown === reviews);
check('checks are for close calls, not every point', reviews > 0 && reviews / (points + faults) < 0.2, `${reviews} in ${points} points and ${faults} faults`);

const s = flying(1, L + LINE_REACH + 1, 20);
for (let i = 0; i < 60 && s.match.phase === 'rally'; i++) step(s, [EMPTY_INPUT, EMPTY_INPUT]);
check('a ball well out is not checked by itself', !s.review && s.match.phase === 'point-over');
check('it can be checked on request', startReview(s) && s.match.resetTimer === REVIEW.total);
check('only once', !startReview(s));
skipReview(s);
for (let i = 0; i < 15; i++) step(s, [EMPTY_INPUT, EMPTY_INPUT]);
check('skipping goes on to the next serve', s.match.phase === 'serving' && !s.review && s.call === null);

console.log(failures ? `${failures} CALL CHECKS FAILED` : 'All line call checks passed.');
if (failures) process.exit(1);
