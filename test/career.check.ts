/**
 * Career rules, headless: creation, XP and levels, attribute upgrades,
 * rewards, unlocks, the shop, and the save system's recovery paths.
 */
import {
  ACHIEVEMENTS,
  ATTRIBUTE_CAP,
  addXp,
  applyMatchResult,
  buyItem,
  canUpgrade,
  clearNewPlayers,
  effectiveAttributes,
  equipRacket,
  newCareer,
  sanitizeCareer,
  suggestOpponents,
  upgradeAttribute,
  upgradeCost,
  wearOutfit,
  xpToNext,
} from '../src/career/career';
import type { Career, MatchResult } from '../src/career/career';
import { BACKUP_KEY, SAVE_KEY, SaveManager, memoryStorage } from '../src/career/save';
import { ITEMS, PLAYSTYLES, PLAYSTYLE_INFO } from '../src/career/catalog';
import { ROSTER_PLAYERS, TIERS, rosterPlayer } from '../src/career/roster';
import { describe, progressToward } from '../src/career/requirements';
import { DEFAULT_AVATAR } from '../src/game/avatar';
import { ATTRIBUTE_KEYS } from '../src/game/rules';

let failures = 0;
function check(label: string, ok: boolean, detail = '') {
  if (!ok) { failures++; console.log(`FAIL  ${label} ${detail}`); }
  else console.log(`ok    ${label} ${detail}`);
}

const fresh = (): Career =>
  newCareer({
    identity: { firstName: 'Sam', lastName: 'Rivers', nickname: 'The Wall', nationality: 'GB', age: 18 },
    playstyle: 'baseliner',
    color: '#2f7fe8',
    avatar: { ...DEFAULT_AVATAR, character: 'custom' },
  });

const win = (opponentId: string, extra: Partial<MatchResult> = {}): MatchResult => ({
  opponentId,
  won: true,
  sets: [[4, 2]],
  surface: 'hard',
  aces: 1,
  doubleFaults: 0,
  perfectShots: 3,
  winners: 4,
  ...extra,
});

// 1. Roster and catalog are sound.
{
  const ids = new Set(ROSTER_PLAYERS.map((p) => p.id));
  check('1a. 20+ original players, unique ids', ROSTER_PLAYERS.length >= 20 && ids.size === ROSTER_PLAYERS.length, `(${ROSTER_PLAYERS.length})`);
  check('1b. every tier has players', TIERS.every((t) => ROSTER_PLAYERS.some((p) => p.tier === t)));
  check('1c. every "beat" requirement names a real player', ROSTER_PLAYERS.every((p) => p.unlock.kind !== 'beat' || ids.has(p.unlock.id)));
  check('1d. attributes are 1..99', ROSTER_PLAYERS.every((p) => ATTRIBUTE_KEYS.every((k) => p.attributes[k] >= 1 && p.attributes[k] <= 99)));
  const sums = PLAYSTYLES.map((s) => ATTRIBUTE_KEYS.reduce((a, k) => a + PLAYSTYLE_INFO[s].start[k], 0));
  check('1e. playstyles start with equal totals', sums.every((s) => s === sums[0]), `(${sums.join(', ')})`);
  check('1f. every requirement has a description', ROSTER_PLAYERS.every((p) => describe(p.unlock, (id) => rosterPlayer(id)?.firstName ?? id).length > 0));
}

// 2. A new career.
{
  const c = fresh();
  check('2a. starts at level 1 with no XP', c.level === 1 && c.xp === 0 && c.devPoints === 0);
  check('2b. starting players unlocked and not flagged new',
    ROSTER_PLAYERS.filter((p) => p.unlock.kind === 'start').every((p) => c.unlockedPlayers.includes(p.id)) && c.newPlayers.length === 0);
  check('2c. nothing else unlocked', c.unlockedPlayers.length === ROSTER_PLAYERS.filter((p) => p.unlock.kind === 'start').length);
  check('2d. starter kit owned, club racket equipped', c.ownedItems.includes('racket-club') && c.equippedRacket === 'racket-club');
  check('2e. playstyle sets the attributes', ATTRIBUTE_KEYS.every((k) => c.attributes[k] === PLAYSTYLE_INFO.baseliner.start[k]));
}

// 3. XP and levels.
{
  check('3a. XP curve rises', xpToNext(1) === 100 && xpToNext(2) === 160 && xpToNext(10) > xpToNext(9));
  const c = fresh();
  const one = addXp(c, 99);
  check('3b. 99 XP is not a level', one.career.level === 1 && one.career.xp === 99);
  const two = addXp(c, 100 + 160 + 5);
  check('3c. one big award can give two levels', two.career.level === 3 && two.career.xp === 5 && two.levelsGained === 2);
  check('3d. 3 development points per level', two.career.devPoints === 6);
  const capped = addXp(c, 1e9);
  check('3e. level is capped', capped.career.level === 50 && capped.career.xp === 0);
}

// 4. Upgrading attributes.
{
  check('4a. cost rises with the value', upgradeCost(50) === 1 && upgradeCost(60) === 2 && upgradeCost(75) === 3 && upgradeCost(90) === 4);
  let c = { ...fresh(), devPoints: 3 };
  const before = c.attributes.serve;
  c = upgradeAttribute(c, 'serve');
  check('4b. upgrade spends points and adds 1', c.attributes.serve === before + 1 && c.devPoints === 3 - upgradeCost(before));
  const broke = { ...c, devPoints: 0 };
  check('4c. no points, no upgrade', upgradeAttribute(broke, 'serve') === broke && !canUpgrade(broke, 'serve'));
  const maxed = { ...c, devPoints: 99, attributes: { ...c.attributes, serve: ATTRIBUTE_CAP } };
  check('4d. 99 is the cap', !canUpgrade(maxed, 'serve') && upgradeAttribute(maxed, 'serve').attributes.serve === ATTRIBUTE_CAP);
}

// 5. Match results, rewards and unlocks.
{
  let c = fresh();
  const first = applyMatchResult(c, win('leo-brandt'));
  c = first.career;
  check('5a. a win is recorded', c.record.wins === 1 && c.record.matches === 1 && c.record.streak === 1 && c.record.beaten.includes('leo-brandt'));
  check('5b. a win pays XP and money', first.rewards.xp > 0 && first.rewards.money > 0 && c.money === 150 + first.rewards.money);
  check('5c. first win unlocks Kai and the achievement',
    c.unlockedPlayers.includes('kai-moana') && c.newPlayers.includes('kai-moana') &&
    first.rewards.unlocks.some((u) => u.kind === 'player' && u.id === 'kai-moana') &&
    first.rewards.unlocks.some((u) => u.kind === 'achievement' && u.id === 'first-win'));
  const loss = applyMatchResult(c, { ...win('tomas-reyes'), won: false, sets: [[2, 4]] });
  check('5d. a loss resets the streak and still pays something', loss.career.record.streak === 0 && loss.career.record.bestStreak === 1 && loss.rewards.xp > 0);
  check('5e. a loss pays less than a win', loss.rewards.xp < first.rewards.xp);
  const vsElite = applyMatchResult(fresh(), win('zara-quinn'));
  check('5f. stronger opponents pay more', vsElite.rewards.xp > first.rewards.xp);
  check('5g. unlocks are granted once', !applyMatchResult(c, win('leo-brandt')).rewards.unlocks.some((u) => u.kind === 'player' && u.id === 'kai-moana'));
  const beatTomas = applyMatchResult(c, win('tomas-reyes')).career;
  check('5h. beating Tomás unlocks Sofia', beatTomas.unlockedPlayers.includes('sofia-marchetti'));
  check('5i. clearing "new" empties the list', clearNewPlayers(c).newPlayers.length === 0);
  check('5j. history is logged', c.history.length === 1 && c.history[0].opponentId === 'leo-brandt');
  const p = progressToward({ kind: 'wins', n: 3 }, { level: c.level, record: c.record, chapter: 1 });
  check('5k. progress toward a requirement', p.have === 1 && p.need === 3 && !p.done);
  // Win enough to cross a few thresholds and check that nothing breaks.
  let run = fresh();
  for (let i = 0; i < 12; i++) run = applyMatchResult(run, win('leo-brandt', { perfectShots: 6, aces: 2 })).career;
  check('5l. a 12-match run levels up and unlocks Aria', run.level > 3 && run.unlockedPlayers.includes('aria-castellane'), `(level ${run.level})`);
  check('5m. streak achievements', run.achievements.includes('streak-3') && run.achievements.includes('streak-10'));
  check('5n. every achievement id is unique', new Set(ACHIEVEMENTS.map((a) => a.id)).size === ACHIEVEMENTS.length);
}

// 6. Shop and equipment.
{
  let c = fresh();
  check('6a. cannot afford a 600 racket at start', !buyItem(c, 'racket-power').ok);
  c = { ...c, money: 1000 };
  const bought = buyItem(c, 'racket-power');
  check('6b. buying spends money', bought.ok && bought.career.money === 400 && bought.career.ownedItems.includes('racket-power'));
  if (bought.ok) {
    c = equipRacket(bought.career, 'racket-power');
    check('6c. equipping sets the racket model', c.equippedRacket === 'racket-power' && c.avatar.racketModel === 'power');
    const eff = effectiveAttributes(c);
    check('6d. racket bonuses apply', eff.power === c.attributes.power + 5 && eff.accuracy === c.attributes.accuracy - 2);
    check('6e. cannot buy twice', !buyItem(c, 'racket-power').ok);
  }
  check('6f. earned items are not for sale', !buyItem({ ...c, money: 1e6 }, 'racket-spin').ok);
  check('6g. cannot equip what you do not own', equipRacket(c, 'racket-tour').equippedRacket !== 'racket-tour');
  const dressed = wearOutfit(c, 'outfit-club');
  check('6h. outfits change colour and kit', dressed.color === '#2f7fe8' && dressed.avatar.shirtDesign === 'hoops');
  check('6i. every racket has a model', ITEMS.filter((i) => i.kind === 'racket').every((i) => !!i.racketModel));
}

// 7. Validation.
{
  check('7a. junk is refused', sanitizeCareer(null) === null && sanitizeCareer(42) === null && sanitizeCareer({}) === null);
  const c = fresh();
  const roundTrip = sanitizeCareer(JSON.parse(JSON.stringify(c)));
  check('7b. a career survives a round trip', !!roundTrip && JSON.stringify(roundTrip) === JSON.stringify(c));
  const hacked = sanitizeCareer({
    ...c,
    level: 9999,
    money: -50,
    attributes: { ...c.attributes, power: 500 },
    unlockedPlayers: ['not-a-player', 'leo-brandt'],
    ownedItems: ['racket-tour', 'fake'],
    equippedRacket: 'fake',
    identity: { firstName: 'X'.repeat(80), nationality: 'nope', age: 3 },
  });
  check('7c. bad values are repaired',
    !!hacked && hacked.level === 50 && hacked.money === 0 && hacked.attributes.power === ATTRIBUTE_CAP &&
    !hacked.unlockedPlayers.includes('not-a-player') && !hacked.ownedItems.includes('fake') &&
    hacked.equippedRacket === 'racket-club' && hacked.identity.firstName.length <= 16 &&
    hacked.identity.nationality === 'GB' && hacked.identity.age === 16);
  const old = sanitizeCareer({ ...c, record: { wins: 1 }, unlockedPlayers: [] });
  check('7d. earned-but-missing unlocks are granted on load', !!old && old.unlockedPlayers.includes('kai-moana'));
}

// 8. Save system.
{
  const storage = memoryStorage();
  const saves = new SaveManager(storage);
  check('8a. empty storage has no save', !saves.hasSave() && saves.load().status === 'none');
  const c = fresh();
  check('8b. save then load', saves.save(c) && saves.load().status === 'ok');
  const c2 = applyMatchResult(c, win('leo-brandt')).career;
  saves.save(c2);
  const loaded = saves.load();
  check('8c. latest save wins', loaded.status === 'ok' && loaded.career.record.wins === 1);
  check('8d. backup holds the previous save', JSON.parse(storage.data.get(BACKUP_KEY) ?? '{}').record?.wins === 0);
  storage.data.set(SAVE_KEY, '{"broken json');
  const recovered = saves.load();
  check('8e. corrupt main save falls back to the backup', recovered.status === 'recovered' && recovered.career.id === c.id);
  check('8f. recovery heals the main copy', saves.load().status === 'ok');
  storage.data.set(SAVE_KEY, 'garbage');
  storage.data.set(BACKUP_KEY, 'garbage');
  check('8g. both copies corrupt is reported, not thrown', saves.load().status === 'corrupt');
  saves.delete();
  check('8h. delete removes both copies', !saves.hasSave());
  const full = new SaveManager({ getItem: () => null, setItem: () => { throw new Error('QuotaExceeded'); }, removeItem: () => {} });
  check('8i. a full disk returns false instead of throwing', full.save(c) === false);
}

// 9. Opponent suggestions.
{
  const c = fresh();
  const picks = suggestOpponents(c);
  check('9a. three distinct real opponents', picks.length === 3 && new Set(picks).size === 3 && picks.every((id) => !!rosterPlayer(id)), `(${picks.join(', ')})`);
}

console.log(failures ? `\n${failures} career check(s) FAILED` : '\nall career checks passed');
process.exit(failures ? 1 : 0);
