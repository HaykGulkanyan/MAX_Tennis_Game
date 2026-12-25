/**
 * The tour, headless: draws are fair and repeatable, tournaments always end,
 * rankings match the story and stay lively, sponsors pay once, and saves
 * survive. Ends with simulated careers of two years.
 */
import { newCareer, sanitizeCareer } from '../src/career/career';
import type { Career, MatchResult } from '../src/career/career';
import { item } from '../src/career/catalog';
import { rosterPlayer } from '../src/career/roster';
import { DEFAULT_AVATAR } from '../src/game/avatar';
import { MISSIONS } from '../src/story/missions';
import { EVENTS, LEVELS, eventsInWeek } from '../src/tour/events';
import { BRANDS, CONTRACTS } from '../src/tour/sponsors';
import {
  activeEvent, bracket, contractDone, contractProgress, drawFor, enterEvent, entryState, offerState, rankings, recordTourMatch,
  reputation, roundsIn, settleTour, sign, sponsorNews, weekOfDay, withdraw, worldRank,
} from '../src/tour/tour';
import { afterFreeMatch, rest, travel } from '../src/world/world';
import { applyMatchResult } from '../src/career/career';

let failures = 0;
const check = (label: string, ok: boolean, detail: unknown = '') => {
  if (!ok) failures += 1;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}${ok ? '' : ` — ${JSON.stringify(detail)}`}`);
};
const fresh = (): Career =>
  newCareer({ identity: { firstName: 'Ana', lastName: 'Lima', nickname: '', nationality: 'BR', age: 18 }, playstyle: 'all-court', color: '#2f7fe8', avatar: DEFAULT_AVATAR });
const main = MISSIONS.filter((m) => m.kind === 'main').map((m) => m.id);
const upTo = (id: string) => main.slice(0, main.indexOf(id) + 1);
const at = (done: string[], failed: string[] = [], flags: Record<string, number> = {}, chapter = 6): Career => {
  const c = fresh();
  return settleTour({ ...c, story: { ...c.story, completedMissions: done, failedMissions: failed, flags, chapter } });
};
const match = (opponentId: string, won: boolean, extra: Partial<MatchResult> = {}): MatchResult => ({
  opponentId, won, sets: [won ? [4, 1] : [1, 4]], surface: 'clay', aces: 1, doubleFaults: 0, perfectShots: 6, winners: 4, ...extra,
});
const toDay = (c: Career, dow: number) => {
  let n = c;
  while (((n.world.day - 1) % 7) + 1 !== dow) n = rest(n);
  return n;
};

// Draws
let badDraw = '';
for (const e of EVENTS) for (let w = 1; w <= 40; w++) {
  const d = drawFor(e, w);
  if (d.length !== LEVELS[e.level].draw || d[0] !== 'you' || new Set(d).size !== d.length) badDraw = `${e.id}@${w}: ${d.length}`;
  if (JSON.stringify(bracket(d, 'x')) !== JSON.stringify(bracket(drawFor(e, w), 'x'))) badDraw = 'not repeatable';
}
check('every draw is full, has no doubles and repeats exactly', !badDraw, badDraw);
check('every week has a challenger', Array.from({ length: 16 }, (_, i) => eventsInWeek(i + 1)).every((l) => l[0].level === 'challenger' && l.length === 2));

// Entering
const cup = at(upTo('c1-cup'), [], {}, 2);
const event = eventsInWeek(1)[0];
check('closed before the Summer Cup', entryState(toDay(fresh(), 3), event, 1) === 'story');
check('entries open on Wednesday', entryState(cup, event, 1) === 'later' && entryState(toDay(cup, 3), event, 1) === 'open');
check('and close after Saturday', entryState(toDay(cup, 7), event, 1) === 'over');
check('masters need a ranking', entryState(at(['c1-cup'], ['c1-cup'], {}, 2), eventsInWeek(4)[1], 4) === 'rank');

// Winning one
let c = enterEvent(toDay(cup, 3), event.id);
check('entering starts a tournament, once', !!activeEvent(c) && enterEvent(c, event.id) === c);
check('the wrong match does not count', recordTourMatch(c, match('zara-quinn', true)) === null);
const before = c;
let last = null as ReturnType<typeof recordTourMatch>;
for (let r = 0; r < roundsIn(event); r++) {
  last = recordTourMatch(c, match(activeEvent(c)!.opponent, true));
  c = last!.career;
}
check('winning every round is a title', last?.summary.titleWon === event.name && c.record.tournamentsWon === before.record.tournamentsWon + 1 && !c.tour.active);
check('with points, money and history', c.tour.mine > before.tour.mine && c.money > before.money + LEVELS.challenger.money && c.tour.history[0].result === 'Champion');
const lost = recordTourMatch(before, match(activeEvent(before)!.opponent, false))!;
check('losing ends it, with a real champion', !lost.career.tour.active && !!rosterPlayer(lost.career.tour.history[0].champion) && lost.career.record.tournamentsWon === before.record.tournamentsWon);
check('a lost match still pays something', lost.career.money > before.money && lost.career.tour.mine > before.tour.mine);
let waited = before;
for (let i = 0; i < 60; i++) waited = rest(waited);
check('rounds wait for you', activeEvent(waited)?.opponent === activeEvent(before)?.opponent);
check('withdrawing frees you', withdraw(before).tour.active === null);

// Rankings and the story
check('unranked at the start', worldRank(fresh()) === null);
const table = rankings(cup);
check('ranks are unique and in order', table.every((r, i) => i === 0 || r.rank > table[i - 1].rank));
check('winning in Sydney: top ten', (worldRank(at(upTo('c5-harbour'))) ?? 99) <= 10, worldRank(at(upTo('c5-harbour'))));
check('losing that final: top fifteen', (worldRank(at(upTo('c5-harbour'), ['c5-harbour'])) ?? 99) <= 15);
const one = at(upTo('c6-number1'), [], { number1: 1 });
check('beating Zara makes you number one', worldRank(one) === 1);
let held = one;
for (let i = 0; i < 140; i++) held = settleTour(rest(held));
check('and you hold it until the story ends', worldRank(held) === 1, worldRank(held));
let grind = at(upTo('c5-harbour'));
grind = settleTour({ ...grind, tour: { ...grind.tour, mine: 90000 } });
check('nobody skips that match', worldRank(settleTour(rest(toDay(grind, 7)))) !== 1);
check('credits are given once', settleTour(cup) === cup);
let years = fresh();
let top = new Set<string>();
for (let i = 0; i < 7 * 104; i++) {
  years = rest(years);
  top.add(rankings(years)[0].id);
}
const spread = rankings(years);
check('after two years others have moved, but not absurdly', spread.some((r) => r.moved !== 0) && spread[0].rank === 1 && (spread.find((r) => r.id === 'zara-quinn')?.rank ?? 99) <= 6, spread.slice(0, 6));
check('Rookies stay behind the elite', (spread.find((r) => r.id === 'kai-moana')?.rank ?? 0) > 200, spread.find((r) => r.id === 'kai-moana'));

// Sponsors
const bad = CONTRACTS.filter((k) => !BRANDS[k.brand] || (k.item && !item(k.item)) || (k.after && !CONTRACTS.some((x) => x.id === k.after)));
check('contracts are consistent; five brands', bad.length === 0 && Object.keys(BRANDS).length >= 5, bad);
const offers = at(upTo('c2-offers'), [], { sponsor: 1 }, 2);
let s = sign(offers, 'volt-1');
check('signing pays, more for the brand you chose', s.money === offers.money + 150);
check('no signing before the story introduces them', sign(cup, 'volt-1') === cup);
for (let i = 0; i < 4; i++) {
  const prev = s;
  const r = applyMatchResult(s, match('leo-brandt', true));
  s = settleTour(afterFreeMatch(r.career, match('leo-brandt', true), r.rewards, false).career);
  if (i === 3) check('the goal pays its bonus once', contractDone(s, 'volt-1') && sponsorNews(prev, s).contracts.length === 1 && s.money === prev.money + r.rewards.money + 250 && settleTour(s) === s);
}
check('then the next contract is on the table', offerState(s, CONTRACTS[1]) !== 'after');
let late = sign(offers, 'volt-1');
const money = late.money;
for (let i = 0; i < 35; i++) late = settleTour(rest(late));
check('running out of time costs nothing', late.tour.contracts.length === 0 && late.money >= money && !contractDone(late, 'volt-1'));
check('the signing fee is paid once', sign(late, 'volt-1').money === late.money && !!contractProgress(sign(late, 'volt-1'), 'volt-1'));
check('reputation grows', reputation(fresh()) < reputation(cup) && reputation(cup) < reputation(one) && reputation(one) <= 100, [reputation(cup), reputation(one)]);

// Saves
check('a mid-tournament save survives', JSON.stringify(sanitizeCareer(JSON.parse(JSON.stringify(before)))?.tour) === JSON.stringify(before.tour));
const old = JSON.parse(JSON.stringify(at(upTo('c4-lumiere')))) as Record<string, unknown>;
delete old.tour;
check('a Phase 4 save is ranked by its story', (worldRank(settleTour(sanitizeCareer(old)!)) ?? 999) <= 30);
const broken = sanitizeCareer({ ...old, tour: { points: { 'zara-quinn': 'x' }, mine: NaN, active: { eventId: 'dune-open', draw: ['you', 'nobody'] }, history: [1, null], contracts: 'no' } });
check('a broken tour is repaired', !!broken && broken.tour.mine === 0 && broken.tour.active === null && rankings(broken).length > 20);

// Whole careers: enter everything, win at different rates
for (const rate of [0, 0.5, 0.75, 1]) {
  let k = settleTour({ ...at(MISSIONS.map((m) => m.id), [], { number1: 1 }, 7) });
  let played = 0;
  let stuck = '';
  for (let day = 0; day < 7 * 104 && !stuck; day++) {
    const week = weekOfDay(k.world.day);
    const open = eventsInWeek(week).reverse().find((e) => entryState(k, e, week) === 'open');
    if (open) {
      k = enterEvent(k, open.id);
      if (k.world.city !== open.city) k = travel(k, open.city);
      for (let guard = 0; k.tour.active; guard++) {
        const a = activeEvent(k);
        const done = a && guard < 5 ? recordTourMatch(k, match(a.opponent, (played * 0.618) % 1 < rate)) : null;
        if (!done) { stuck = `${open.id}@${week}`; break; }
        k = settleTour(done.career);
        played++;
      }
    }
    for (const x of CONTRACTS) k = sign(k, x.id);
    k = settleTour(rest(k));
  }
  const deals = CONTRACTS.filter((x) => contractDone(k, x.id)).length;
  console.log(`     win rate ${rate}: ${played} matches, ${k.record.tournamentsWon} titles, rank ${worldRank(k)}, ${k.money} cr, ${deals}/${CONTRACTS.length} contracts`);
  if (rate === 0) check('losing everything drops you down the rankings', (worldRank(k) ?? 999) > 25, worldRank(k));
  if (rate === 0) check('losing pays under 100 credits a match, so the best racket takes 60 losses or more', k.money / played < 100, k.money / played);
  check(`two years at win rate ${rate} never get stuck`, !stuck && (rate < 1 || worldRank(k) === 1) && !!sanitizeCareer(JSON.parse(JSON.stringify(k))), stuck);
}

if (failures) {
  console.log(`${failures} failed`);
  process.exit(1);
}
console.log('All tour checks passed.');
