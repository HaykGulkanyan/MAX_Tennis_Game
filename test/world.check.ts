/**
 * Life between matches, headless: energy never blocks anything, training and
 * the showdown pay what they promise, the phone delivers each thing once, and
 * a broken or older save is repaired.
 */
import { applyMatchResult, newCareer, sanitizeCareer } from '../src/career/career';
import type { Career, MatchResult } from '../src/career/career';
import { rosterPlayer } from '../src/career/roster';
import { DEFAULT_AVATAR } from '../src/game/avatar';
import { storyCharacter } from '../src/story/characters';
import { MISSIONS, mission } from '../src/story/missions';
import { bondOf, canPlay, currentMainMission, startMission } from '../src/story/story';
import type { Cond } from '../src/story/types';
import { ACCOUNTS, MESSAGES, POSTS } from '../src/world/phone';
import {
  DRILLS, MATCH_ENERGY, afterFreeMatch, deliver, isShowdownDay, rankings, readThread, reply, rest, showdownOpen,
  showdownOpponent, spendEnergy, train, travel, unreadCount, weekday, worldRank,
} from '../src/world/world';

let failures = 0;
const check = (label: string, ok: boolean, detail: unknown = '') => {
  if (!ok) failures += 1;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}${ok ? '' : ` — ${JSON.stringify(detail)}`}`);
};

const fresh = (): Career =>
  deliver(newCareer({ identity: { firstName: 'Ana', lastName: 'Lima', nickname: '', nationality: 'BR', age: 18 }, playstyle: 'all-court', color: '#2f7fe8', avatar: DEFAULT_AVATAR }));
const withStory = (c: Career, story: Partial<Career['story']>): Career => ({ ...c, story: { ...c.story, ...story } });
const win: MatchResult = { opponentId: 'leo-brandt', won: true, sets: [[4, 1]], surface: 'clay', aces: 1, doubleFaults: 0, perfectShots: 3, winners: 4 };

// Content
const ids = [...MESSAGES, ...POSTS].map((m) => m.id);
check('message and post ids are unique', new Set(ids).size === ids.length);
const authors = [...MESSAGES.map((m) => m.from), ...POSTS.map((p) => p.who)].filter((a) => !storyCharacter(a) && !ACCOUNTS[a]);
check('every author exists', authors.length === 0, authors);
const refs = (c: Cond): string[] => ('done' in c ? [c.done] : 'won' in c ? [c.won] : 'lost' in c ? [c.lost] : 'not' in c ? refs(c.not) : 'any' in c ? c.any.flatMap(refs) : []);
const badRefs = [...MESSAGES, ...POSTS].flatMap((m) => m.when.flatMap(refs)).filter((id) => !mission(id));
check('every condition names a real mission', badRefs.length === 0, badRefs);

// Days and energy
let c = fresh();
check('a career starts on Monday, day 1, rested', c.world.day === 1 && weekday(1) === 'Mon' && c.world.energy === 100);
for (let i = 0; i < 9; i++) c = spendEnergy(c, MATCH_ENERGY);
check('energy stops at zero', c.world.energy === 0);
const next = currentMainMission(c);
check('the next story mission can start with no energy', !!next && canPlay(c, next) && startMission(c, next.id).story.active?.missionId === next.id);
const slept = rest(c);
check('sleeping brings a new day and full energy', slept.world.day === 2 && slept.world.energy === 100);

// Training
const drill = DRILLS[0];
const good = train(fresh(), drill.id, 1);
const poor = train(fresh(), drill.id, 0);
const tired = train(c, drill.id, 1);
check('better timing trains more', good.gains[0].progress > poor.gains[0].progress && poor.gains[0].progress > 0);
check('training tired still helps, but less', tired.tired && tired.gains[0].progress > 0 && tired.gains[0].progress < good.gains[0].progress / 2);
let t = fresh();
const start = t.attributes.serve;
for (let i = 0; i < 40; i++) t = train(rest(t), drill.id, 1).career;
check('training raises the attribute', t.attributes.serve > start && t.attributes.serve < 99, t.attributes.serve);
for (let i = 0; i < 2000; i++) t = train(t, drill.id, 1).career;
check('attributes stop at 99', t.attributes.serve === 99 && t.attributes.power <= 99);
check('nonsense quality is harmless', Number.isFinite(train(fresh(), drill.id, NaN).gains[0].progress) && train(fresh(), 'nope', 1).gains.length === 0);

// Showdown
let s = fresh();
while (!isShowdownDay(s.world.day)) s = rest(s);
check('the showdown is on Sunday', weekday(s.world.day) === 'Sun' && showdownOpen(s) && !!rosterPlayer(showdownOpponent(s)));
const played = applyMatchResult(s, win);
const paid = afterFreeMatch(played.career, win, played.rewards, true);
check('it pays double', paid.career.money === s.money + 2 * played.rewards.money && paid.rewards.money === 2 * played.rewards.money);
check('once a week', !showdownOpen(paid.career));
const again = afterFreeMatch(paid.career, win, played.rewards, true);
check('a rematch pays the normal prize', again.career.money === paid.career.money);

// Travel
check('Paris is closed in chapter 1', travel(fresh(), 'paris').world.city === 'beach');
const flown = travel(withStory(fresh(), { chapter: 4 }), 'paris');
check('Paris opens in chapter 4 and takes a day', flown.world.city === 'paris' && flown.world.day === 2);

// Phone
let p = deliver(withStory(fresh(), { completedMissions: ['c1-arrival'] }));
const got = p.world.inbox.length;
check('a message arrives after its mission', got === 1 && unreadCount(p) === 1);
check('nothing is delivered twice', deliver(p) === p);
const before = bondOf(p, 'sam');
p = reply(p, 'm-sam-tryout', 0);
check('a reply changes the bond, once', bondOf(p, 'sam') === before + 1 && reply(p, 'm-sam-tryout', 1) === p && unreadCount(p) === 0);
check('reading marks a thread read', unreadCount(readThread(deliver(withStory(fresh(), { completedMissions: ['c1-arrival'] })), 'sam')) === 0);
const all = deliver(withStory(fresh(), { completedMissions: MISSIONS.map((m) => m.id), flags: { number1: 1 } }));
check('every message can arrive', all.world.inbox.length === MESSAGES.length, all.world.inbox.length);

// Rankings follow the story
check('unranked before the first win', worldRank(fresh()) === null);
const at = (done: string[], failed: string[] = [], flags = {}) => {
  const base = withStory(fresh(), { completedMissions: done, failedMissions: failed, flags });
  return { ...base, record: { ...base.record, wins: 20 } };
};
const main = MISSIONS.filter((m) => m.kind === 'main').map((m) => m.id);
const upTo = (id: string) => main.slice(0, main.indexOf(id) + 1);
check('winning in Sydney puts you in the top ten', (worldRank(at(upTo('c5-harbour'))) ?? 99) <= 10);
check('losing that final: top fifteen', (worldRank(at(upTo('c5-harbour'), ['c5-harbour'])) ?? 99) <= 15);
check('number one when the story says so', worldRank(at(main, [], { number1: 1 })) === 1);
check('and only then', main.every((id) => (worldRank(at(upTo(id))) ?? 2) > 1));
const table = rankings(at(main, [], { number1: 1 }));
check('no two players share a rank', new Set(table.map((r) => r.rank)).size === table.length && table[0].you);

// Saves
const old = JSON.parse(JSON.stringify(fresh())) as Record<string, unknown>;
delete old.world;
check('a Phase 3 save gets a world', sanitizeCareer(old)?.world.day === 1);
const same = sanitizeCareer(JSON.parse(JSON.stringify(p)));
check('a save survives unchanged', JSON.stringify(same?.world) === JSON.stringify(p.world));
const broken = sanitizeCareer({ ...old, world: { day: -4, energy: 'x', city: 'mars', training: { serve: 1e9, nope: 3 }, inbox: [null, { id: 'a' }, { id: 'a' }], feed: 7 } });
check('a broken world is repaired', !!broken && broken.world.day === 1 && broken.world.energy === 100 && broken.world.city === 'beach' && broken.world.training.serve === 100 && broken.world.inbox.length === 1, broken?.world);

if (failures) {
  console.log(`${failures} failed`);
  process.exit(1);
}
console.log('All world checks passed.');
