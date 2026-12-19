/**
 * Whole matches, AI against AI, on every surface and format.
 *
 * The point is the property the brief insists on: the scoring can never get
 * stuck. Every match must finish within a generous tick budget, with a legal
 * final score. It also prints how the tennis plays (rally length, faults,
 * how points end) so tuning changes can be judged by numbers.
 */
import { createInitialSnapshot, step } from '../src/game/simulation';
import { createAi } from '../src/game/ai';
import type { AiStyle } from '../src/game/ai';
import { defaultConfig, FORMATS, SURFACES, DEFAULT_ATTRIBUTES } from '../src/game/rules';
import type { FormatId, Surface, Attributes } from '../src/game/rules';
import type { Difficulty, GameEvent } from '../src/game/types';
import { wonSet } from '../src/game/tennisScore';

let failures = 0;
function check(label: string, ok: boolean, detail = '') {
  if (!ok) { failures++; console.log(`FAIL  ${label} ${detail}`); }
  else console.log(`ok    ${label} ${detail}`);
}

type Result = {
  done: boolean;
  ticks: number;
  points: number;
  hits: number;
  faults: number;
  doubleFaults: number;
  lets: number;
  reasons: Record<string, number>;
  winner: number | null;
  setScores: [number, number][];
  sets: [number, number];
  tiebreaks: number;
  maxRally: number;
};

function play(
  format: FormatId,
  surface: Surface,
  diff: [Difficulty, Difficulty],
  styles: [AiStyle, AiStyle] = ['all-round', 'all-round'],
  attrs: [Attributes, Attributes] = [DEFAULT_ATTRIBUTES, DEFAULT_ATTRIBUTES],
  seed = 1,
  maxTicks = 60 * 60 * 90,
): Result {
  const s = createInitialSnapshot(
    defaultConfig({ format: { ...FORMATS[format].format }, surface, attributes: [{ ...attrs[0] }, { ...attrs[1] }] }),
    seed,
  );
  const a = createAi(diff[0], 0, styles[0]);
  const b = createAi(diff[1], 1, styles[1]);
  const r: Result = { done: false, ticks: 0, points: 0, hits: 0, faults: 0, doubleFaults: 0, lets: 0, reasons: {}, winner: null, setScores: [], sets: [0, 0], tiebreaks: 0, maxRally: 0 };
  let wasTiebreak = false;
  for (let i = 0; i < maxTicks; i++) {
    const ev: GameEvent[] = step(s, [a(s, 0), b(s, 1)]);
    for (const e of ev) {
      if (e.type === 'hit') r.hits++;
      if (e.type === 'fault') { r.faults++; if (e.second) r.doubleFaults++; }
      if (e.type === 'let') r.lets++;
      if (e.type === 'score') {
        r.points++;
        const reason = s.match.reason ?? 'none';
        r.reasons[reason] = (r.reasons[reason] ?? 0) + 1;
      }
    }
    if (s.match.tiebreak && !wasTiebreak) r.tiebreaks++;
    wasTiebreak = s.match.tiebreak;
    if (s.match.phase === 'match-over') { r.done = true; r.ticks = i; break; }
  }
  r.winner = s.match.winner;
  r.setScores = s.match.setScores;
  r.sets = s.match.sets;
  r.maxRally = Math.max(s.stats[0].longestRally, s.stats[1].longestRally);
  return r;
}

/** Every finished set must be a legal score for the format. */
function legalSets(r: Result, format: FormatId): boolean {
  const f = FORMATS[format].format;
  return r.setScores.every(([g0, g1]) => {
    const w = g0 > g1 ? 0 : 1;
    const games: [number, number] = [g0, g1];
    const tb = f.winByTwo && f.tiebreak && Math.max(g0, g1) === f.gamesPerSet + 1 && Math.min(g0, g1) === f.gamesPerSet;
    return tb || wonSet(games, w as 0 | 1, f);
  });
}

// --- 1. Every format and surface finishes, with a legal score ---
const summary: Record<string, { pts: number; hits: number; faults: number; df: number; secs: number; reasons: Record<string, number> }> = {};
for (const surface of SURFACES) {
  for (const format of ['classic', 'short', 'short3', 'full'] as FormatId[]) {
    for (const diff of [['medium', 'medium'], ['hard', 'easy'], ['hard', 'hard']] as [Difficulty, Difficulty][]) {
      const r = play(format, surface, diff, undefined, undefined, 7 + format.length);
      const label = `${format} on ${surface}, ${diff.join(' v ')}`;
      check(`${label}: finishes`, r.done, `ticks=${r.ticks} points=${r.points}`);
      if (!r.done) continue;
      const need = FORMATS[format].format.setsToWin;
      check(`${label}: winner has the sets`, r.winner !== null && r.sets[r.winner] === need, `sets=${r.sets}`);
      check(`${label}: legal set scores`, legalSets(r, format), JSON.stringify(r.setScores));
      const sum = (summary[surface] ??= { pts: 0, hits: 0, faults: 0, df: 0, secs: 0, reasons: {} });
      sum.pts += r.points; sum.hits += r.hits; sum.faults += r.faults; sum.df += r.doubleFaults; sum.secs += r.ticks / 60;
      for (const [k, v] of Object.entries(r.reasons)) sum.reasons[k] = (sum.reasons[k] ?? 0) + v;
    }
  }
}

// --- 2. Surfaces really play differently ---
for (const [surface, sum] of Object.entries(summary)) {
  console.log(`  ${surface}: ${(sum.hits / sum.pts).toFixed(2)} hits/point, ${(sum.secs / sum.pts).toFixed(1)}s/point, faults/point ${(sum.faults / sum.pts).toFixed(2)}, double faults ${sum.df}, reasons ${JSON.stringify(sum.reasons)}`);
}
// --- 3. Difficulty matters: hard beats easy most of the time ---
{
  let hardWins = 0;
  const n = 8;
  for (let seed = 0; seed < n; seed++) {
    const r = play('short', 'hard', ['hard', 'easy'], undefined, undefined, 100 + seed);
    if (r.winner === 0) hardWins++;
  }
  check('hard AI beats easy AI most matches', hardWins >= 6, `${hardWins}/${n}`);
}

// --- 4. Attributes matter: a strong player beats a weak one at equal AI ---
{
  const strong: Attributes = { ...DEFAULT_ATTRIBUTES };
  const weak: Attributes = { ...DEFAULT_ATTRIBUTES };
  for (const k of Object.keys(strong) as (keyof Attributes)[]) { strong[k] = 85; weak[k] = 25; }
  let strongWins = 0;
  const n = 8;
  for (let seed = 0; seed < n; seed++) {
    const r = play('short', 'hard', ['medium', 'medium'], undefined, [strong, weak], 200 + seed);
    if (r.winner === 0) strongWins++;
  }
  check('high attributes beat low attributes', strongWins >= 6, `${strongWins}/${n}`);
}

// --- 5. Every AI style can finish a match ---
for (const style of ['power', 'defender', 'strategist', 'serve-volley'] as AiStyle[]) {
  const r = play('short', 'grass', ['medium', 'medium'], [style, 'all-round'], undefined, 300);
  check(`style ${style} finishes a match`, r.done, `ticks=${r.ticks} winner=${r.winner}`);
}

// --- 6. A long format finishes too (best of 3 full sets) ---
{
  const r = play('full3', 'clay', ['hard', 'hard'], undefined, undefined, 42, 60 * 60 * 240);
  check('best of 3 full sets finishes', r.done, `ticks=${r.ticks} sets=${JSON.stringify(r.setScores)} tiebreaks=${r.tiebreaks}`);
  check('best of 3 full sets is legal', legalSets(r, 'full3'), JSON.stringify(r.setScores));
}

console.log(failures ? `\n${failures} CHECK(S) FAILED` : '\nALL MATCH CHECKS PASSED');
if (failures) process.exitCode = 1;
