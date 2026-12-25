/** Phase 6, headless: pressure points, the camera's paths, and the score of the soundtrack. */
import { MOODS, barsIn, beatsPerBar, compose } from '../src/audio/music';
import { FORMATS } from '../src/game/rules';
import type { MatchFormat } from '../src/game/rules';
import { pressurePoint } from '../src/game/pressure';
import type { PlayerSide } from '../src/game/types';
import { ENTRANCE, entrancePose, finalePose } from '../src/scene/director';

let failures = 0;
const check = (label: string, ok: boolean, detail: unknown = '') => {
  if (!ok) failures += 1;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}${ok ? '' : ` — ${JSON.stringify(detail)}`}`);
};

const at = (scores: [number, number], games: [number, number], server: PlayerSide, format: MatchFormat, more: { sets?: [number, number]; tiebreak?: boolean; winner?: PlayerSide } = {}) => {
  const p = pressurePoint({ scores, games, server, sets: more.sets ?? [0, 0], tiebreak: more.tiebreak ?? false, winner: more.winner ?? null }, format);
  return p ? `${p.kind}${p.side}` : 'none';
};
const short = FORMATS.short.format;
const three = FORMATS.short3.format;
const cases: [string, string, string][] = [
  ['an ordinary point', at([1, 0], [0, 0], 0, short), 'none'],
  ['a game point on serve is not a break', at([3, 0], [0, 0], 0, short), 'none'],
  ['a break point', at([1, 3], [0, 0], 0, short), 'break1'],
  ['deuce is nobody’s', at([3, 3], [3, 0], 0, short), 'none'],
  ['advantage at 3-0 is match point in one set', at([4, 3], [3, 0], 0, short), 'match0'],
  ['3-3 needs two games', at([3, 0], [3, 3], 0, short), 'none'],
  ['the first set of three is a set point', at([3, 0], [3, 1], 0, three), 'set0'],
  ['a set up it is match point', at([3, 0], [3, 1], 0, three, { sets: [1, 0] }), 'match0'],
  ['tie-break at 6-5', at([6, 5], [4, 4], 1, short, { tiebreak: true }), 'match0'],
  ['tie-break at 6-6', at([6, 6], [4, 4], 1, short, { tiebreak: true }), 'none'],
  ['classic rules, 2-2: match point beats break point', at([1, 3], [2, 2], 0, FORMATS.classic.format), 'match1'],
  ['nothing after the match', at([3, 0], [3, 0], 0, short, { winner: 0 }), 'none'],
];
for (const [label, got, want] of cases) check(`pressure: ${label}`, got === want, { got, want });

const players = [{ x: 1.5, z: -12 }, { x: -1.5, z: 12 }] as const;
let bad: unknown = null;
for (const side of [0, 1] as const) {
  for (let t = 0; t <= ENTRANCE.end; t += 0.05) {
    const p = entrancePose(t, side, players);
    if (![...p.eye, ...p.look, p.fov].every(Number.isFinite) || p.eye[1] < 0.5) bad = { side, t, p };
    // Portraits are shot from in front, inside the courtside boards.
    if (t > ENTRANCE.you && (Math.abs(p.eye[2]) > 12 || Math.abs(p.eye[0]) > 6)) bad = { side, t, p };
  }
  for (let t = 0; t < 120; t += 0.5) {
    const p = finalePose(t, players[side], side);
    const d = Math.hypot(p.eye[0] - players[side].x, p.eye[2] - players[side].z);
    if (d < 3 || d > 6 || p.eye[1] < 1) bad = { side, t, p };
  }
}
check('the camera stays above ground, near the players and off the stands', bad === null, bad);

for (const mood of MOODS) {
  const bars = barsIn(mood) ?? 24;
  const wrong = [];
  for (let bar = 0; bar < bars; bar++) {
    const notes = compose(mood, bar);
    if (!notes.length) wrong.push({ bar, empty: true });
    for (const n of notes) {
      if (n.beat < 0 || n.beat >= beatsPerBar || n.beat + n.beats > beatsPerBar + 0.01 || n.vel <= 0 || n.vel > 1 || n.midi < 26 || n.midi > 96) wrong.push({ bar, n });
    }
  }
  check(`music: ${mood} fills every bar with playable notes`, wrong.length === 0, wrong.slice(0, 2));
  if (barsIn(mood) !== null) check(`music: ${mood} ends`, compose(mood, bars).length === 0);
}
const same = JSON.stringify(compose('title', 0)) === JSON.stringify(compose('title', 8));
check('music: the title changes between sections', !same);

console.log(failures ? `${failures} failed` : 'All polish checks passed.');
process.exit(failures ? 1 : 0);
