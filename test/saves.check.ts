/**
 * Save games: the three slots, and matches left unfinished. A resumed match
 * must carry on from exactly the same score, and a damaged save must be
 * refused rather than crash the game.
 */
import { newCareer } from '../src/career/career';
import { SaveManager, memoryStorage } from '../src/career/save';
import { DEFAULT_AVATAR } from '../src/game/avatar';
import { createAi } from '../src/game/ai';
import { FORMATS, defaultConfig } from '../src/game/rules';
import { createInitialSnapshot, step } from '../src/game/simulation';
import type { GameSnapshot } from '../src/game/types';
import { careerKey, parseSavedMatch, readMatch, writeMatch } from '../src/state/matchSave';
import type { SavedMatch } from '../src/state/matchSave';

let failures = 0;
function check(label: string, ok: boolean, detail = ''): void {
  if (!ok) failures++;
  console.log(`${ok ? 'ok   ' : 'FAIL '} ${label} ${detail}`);
}

const make = (firstName: string) =>
  newCareer({
    identity: { firstName, lastName: 'Rivers', nickname: '', nationality: 'GB', age: 18 },
    playstyle: 'baseliner',
    color: '#2f7fe8',
    avatar: { ...DEFAULT_AVATAR, character: 'custom' },
  } as Parameters<typeof newCareer>[0]);

const storage = memoryStorage();
const saves = new SaveManager(storage);
check('slots start empty', saves.slots().every((s) => s === null));
const a = make('Ana');
const b = make('Ben');
saves.save(a);
check('saving to a slot works', saves.saveSlot(1, a) && saves.saveSlot(3, b));
const slots = saves.slots();
check('each slot keeps its own career', slots[0]?.identity.firstName === 'Ana' && slots[1] === null && slots[2]?.identity.firstName === 'Ben');
saves.save({ ...a, money: 9999 });
check('playing on does not change the slot', saves.slots()[0]?.money === a.money);
storage.setItem('maxtennis.career.slot.3', '{broken');
check('a damaged slot reads as empty', saves.slots()[2] === null && saves.slots()[0] !== null);
saves.deleteSlot(1);
check('deleting empties only that slot', saves.slots()[0] === null && saves.load().status === 'ok');

check('a career match cannot resume after another was played', careerKey(a) !== careerKey({ ...a, record: { ...a.record, wins: a.record.wins + 1 } }));
check('or after a day has passed', careerKey(a) !== careerKey({ ...a, world: { ...a.world, day: a.world.day + 1 } }));
check('or in a different career', careerKey(a) !== careerKey(b));
check('buying something does not lose it', careerKey(a) === careerKey({ ...a, money: 1 }));

const play = (s: GameSnapshot, until: (s: GameSnapshot) => boolean) => {
  const x = createAi('hard', 0);
  const y = createAi('medium', 1);
  for (let i = 0; i < 60 * 60 * 40 && !until(s); i++) step(s, [x(s, 0), y(s, 1)]);
};
const live = createInitialSnapshot(defaultConfig({ format: { ...FORMATS.short3.format }, surface: 'clay' }), 99);
play(live, (s) => s.match.games[0] + s.match.games[1] >= 2 && s.match.phase === 'point-over');
const saved: SavedMatch = {
  version: 1, kind: 'ai', savedAt: '2026-12-29T12:00:00Z', venue: 'beach', difficulty: 'hard',
  profiles: [{ name: 'A', color: '#2f7fe8', avatar: DEFAULT_AVATAR }, { name: 'B', color: '#e8503a', avatar: DEFAULT_AVATAR }],
  opponentId: null, careerKey: null, matchKind: 'free', snapshot: live,
};
check('a match can be written', writeMatch(storage, saved));
const back = readMatch(storage, 'ai');
check('and read back with the same score', JSON.stringify(back?.snapshot.match) === JSON.stringify(live.match), JSON.stringify(back?.snapshot.match.games));
check('statistics and rules come back too', JSON.stringify(back?.snapshot.stats) === JSON.stringify(live.stats) && back?.snapshot.config.surface === 'clay' && back.snapshot.config.format.setsToWin === 2);
if (back) {
  play(back.snapshot, (s) => s.match.phase === 'match-over');
  check('a resumed match can be played to the end', back.snapshot.match.winner !== null, JSON.stringify(back.snapshot.match.setScores));
  check('a finished match is not offered again', parseSavedMatch(JSON.stringify({ ...saved, snapshot: back.snapshot }), 'ai') === null);
}
const text = JSON.stringify(saved);
for (const [label, bad] of [
  ['nothing', null], ['half a file', text.slice(0, 300)], ['another kind', text.replace('"kind":"ai"', '"kind":"career"')],
  ['an unknown venue', text.replace('"venue":"beach"', '"venue":"moon"')], ['no snapshot', '{"version":1,"kind":"ai","venue":"beach"}'],
  ['a broken score', text.replace(/"games":\[\d,\d\]/, '"games":["x",0]')],
] as [string, string | null][]) check(`refuses ${label}`, parseSavedMatch(bad, 'ai') === null);
const full = { getItem: () => null, setItem: () => { throw new Error('QuotaExceeded'); }, removeItem: () => {} };
check('full storage is reported, not a crash', !writeMatch(full, saved) && !new SaveManager(full).saveSlot(1, a));

console.log(failures ? `${failures} SAVE CHECKS FAILED` : 'All save checks passed.');
if (failures) process.exit(1);
