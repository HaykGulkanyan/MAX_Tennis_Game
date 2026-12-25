/**
 * The story, headless: the script is consistent (every scene, speaker,
 * opponent and item exists), and the whole story can be played from the
 * first scene to the ending along many paths (winning everything, losing
 * everything, random results and choices) without ever getting stuck.
 */
import { newCareer, sanitizeCareer } from '../src/career/career';
import type { Career, MatchResult } from '../src/career/career';
import { item } from '../src/career/catalog';
import { rosterPlayer } from '../src/career/roster';
import { DEFAULT_AVATAR } from '../src/game/avatar';
import { STORY_CHARACTERS, storyCharacter } from '../src/story/characters';
import { CHAPTERS, MISSIONS, STORY_COMPLETE, mission } from '../src/story/missions';
import { SCENES, storyScene } from '../src/story/scenes';
import {
  activeRound,
  bondOf,
  canPlay,
  check as checkCond,
  completeSceneMission,
  currentMainMission,
  fillText,
  finishScene,
  lineVisible,
  missionStatus,
  objectiveMet,
  openSideMissions,
  recordStoryMatch,
  startMission,
  storyView,
} from '../src/story/story';
import type { Cond, Effects, Line, Mission, Scene } from '../src/story/types';

let failures = 0;
function check(label: string, ok: boolean, detail = '') {
  if (!ok) { failures++; console.log(`FAIL  ${label} ${detail}`); }
  else console.log(`ok    ${label} ${detail}`);
}

const fresh = (): Career =>
  newCareer({
    identity: { firstName: 'Ana', lastName: 'Lima', nickname: '', nationality: 'BR', age: 18 },
    playstyle: 'all-court',
    color: '#2f7fe8',
    avatar: { ...DEFAULT_AVATAR, character: 'custom' },
  });

// --- The script ----------------------------------------------------------------------

const castIds = (s: Scene) => s.cast.map((c) => (typeof c === 'string' ? c : c.id));
const known = (id: string) => !!storyCharacter(id) || !!rosterPlayer(id);

function allLines(lines: Line[]): Line[] {
  return lines.flatMap((l) => [l, ...(l.choices ?? []).flatMap((c) => allLines(c.reply ?? []))]);
}

{
  const ids = new Set<string>();
  let dupes = 0;
  for (const s of SCENES) {
    if (ids.has(s.id)) dupes++;
    ids.add(s.id);
  }
  check('scene ids are unique', dupes === 0, `${SCENES.length} scenes`);

  const badCast: string[] = [];
  const offCast: string[] = [];
  for (const s of SCENES) {
    for (const id of castIds(s)) if (!known(id)) badCast.push(`${s.id}:${id}`);
    for (const l of allLines(s.lines)) {
      if (l.who === 'narrator' || l.who === 'you') continue;
      if (!castIds(s).includes(l.who)) offCast.push(`${s.id}:${l.who}`);
    }
  }
  check('every cast member exists', badCast.length === 0, badCast.join(' '));
  check('every speaker is on stage', offCast.length === 0, offCast.join(' '));

  const referenced = new Set<string>();
  const missing: string[] = [];
  for (const m of MISSIONS) {
    const refs = [m.scene, m.intro, m.outro?.success, m.outro?.failure, ...(m.rounds ?? []).map((r) => r.scene)];
    for (const r of refs) {
      if (!r) continue;
      referenced.add(r);
      if (!storyScene(r)) missing.push(`${m.id}:${r}`);
    }
  }
  check('every scene a mission names exists', missing.length === 0, missing.join(' '));
  const orphans = SCENES.filter((s) => !referenced.has(s.id)).map((s) => s.id);
  check('every scene is used by a mission', orphans.length === 0, orphans.join(' '));

  const badOpp = MISSIONS.flatMap((m) => (m.rounds ?? []).filter((r) => !rosterPlayer(r.opponent)).map((r) => `${m.id}:${r.opponent}`));
  check('every opponent is a collection player', badOpp.length === 0, badOpp.join(' '));

  const badItems = MISSIONS.flatMap((m) =>
    (m.reward.items ?? []).map((i) => (typeof i === 'string' ? i : i.id)).filter((id) => !item(id)),
  );
  check('every reward item exists', badItems.length === 0, badItems.join(' '));

  const badBonds = [
    ...MISSIONS.flatMap((m) => Object.keys({ ...m.reward.bonds, ...m.consolation?.bonds })),
    ...SCENES.flatMap((s) => allLines(s.lines).flatMap((l) => (l.choices ?? []).flatMap((c) => Object.keys(c.effects?.bonds ?? {})))),
  ].filter((id) => !storyCharacter(id));
  check('every bond belongs to a story character', badBonds.length === 0, badBonds.join(' '));

  const main = MISSIONS.filter((m) => m.kind === 'main');
  const side = MISSIONS.filter((m) => m.kind === 'side');
  check('six chapters', CHAPTERS.length === 6);
  check('at least 30 main missions', main.length >= 30, `${main.length}`);
  check('at least 15 side missions', side.length >= 15, `${side.length}`);
  check('every chapter has main missions', CHAPTERS.every((c) => main.some((m) => m.chapter === c.n)));
  check('at least 10 story characters', STORY_CHARACTERS.length >= 10, `${STORY_CHARACTERS.length}`);
  check('mission ids are unique', new Set(MISSIONS.map((m) => m.id)).size === MISSIONS.length);
  check(
    'every mission is a scene or a match, not both',
    MISSIONS.every((m) => !!m.scene !== !!m.rounds?.length),
  );
  check(
    'tournament finals are best of three',
    MISSIONS.filter((m) => m.tournament).every((m) => m.rounds?.at(-1)?.format === 'short3'),
  );

  // Every flag a condition reads is set by some choice or reward.
  const setFlags = new Set<string>([
    ...SCENES.flatMap((s) => allLines(s.lines).flatMap((l) => (l.choices ?? []).flatMap((c) => Object.keys(c.effects?.flags ?? {})))),
    ...MISSIONS.flatMap((m) => Object.keys(m.reward.flags ?? {})),
  ]);
  const readFlags: string[] = [];
  const walk = (c: Cond) => {
    if ('flag' in c) readFlags.push(c.flag);
    if ('not' in c) walk(c.not);
    if ('any' in c) c.any.forEach(walk);
  };
  for (const s of SCENES) {
    for (const l of allLines(s.lines)) (l.if ?? []).forEach(walk);
    for (const c of s.cast) if (typeof c !== 'string') c.if.forEach(walk);
  }
  for (const m of MISSIONS) {
    (m.requires ?? []).forEach(walk);
    for (const i of m.reward.items ?? []) if (typeof i !== 'string') i.if.forEach(walk);
  }
  const unset = [...new Set(readFlags)].filter((f) => !setFlags.has(f));
  check('every flag read is set somewhere', unset.length === 0, unset.join(' '));

  // Mission-name conditions point at real missions.
  const missionRefs: string[] = [];
  const walkM = (c: Cond) => {
    if ('won' in c) missionRefs.push(c.won);
    if ('lost' in c) missionRefs.push(c.lost);
    if ('done' in c) missionRefs.push(c.done);
    if ('not' in c) walkM(c.not);
    if ('any' in c) c.any.forEach(walkM);
  };
  for (const s of SCENES) for (const l of allLines(s.lines)) (l.if ?? []).forEach(walkM);
  for (const m of MISSIONS) (m.requires ?? []).forEach(walkM);
  const badRefs = missionRefs.filter((id) => !mission(id));
  check('every mission a condition names exists', badRefs.length === 0, badRefs.join(' '));
}

// --- Conditions and text ---------------------------------------------------------------

{
  const c = fresh();
  check('starting bond comes from the character', bondOf(c, 'sam') === storyCharacter('sam')?.startBond);
  const v = storyView(c, [{ bonds: { sam: 3 }, flags: { x: 2 } }]);
  check('pending choices count in conditions', checkCond({ bond: 'sam', min: 9 }, v) && checkCond({ flag: 'x', min: 2, max: 2 }, v));
  check('bonds are capped at 10', storyView(c, [{ bonds: { sam: 50 } }]).bonds.sam === 10);
  check('unset flags read as 0', checkCond({ flag: 'nope', max: 0 }, v));
  check('not/any work', checkCond({ not: { flag: 'x', max: 1 } }, v) && checkCond({ any: [{ flag: 'nope', min: 1 }, { flag: 'x', min: 1 }] }, v));
  check('fillText fills names', fillText('{first} {last} / {name} / {nick}', c) === 'Ana Lima / Ana Lima / Ana');
}

// --- Playing the story --------------------------------------------------------------------

type Strategy = { win: (m: Mission, round: number) => boolean; choose: (n: number) => number };

/** Watch a scene the way the cutscene player does: lines in order, replies after choices. */
function watch(career: Career, sceneId: string | undefined, strat: Strategy): Career {
  if (!sceneId) return career;
  const scene = storyScene(sceneId);
  if (!scene) throw new Error(`missing scene ${sceneId}`);
  const effects: Effects[] = [];
  let shown = 0;
  const queue = [...scene.lines];
  while (queue.length) {
    const line = queue.shift() as Line;
    if (!lineVisible(line, storyView(career, effects))) continue;
    shown++;
    if (line.choices?.length) {
      const pick = line.choices[strat.choose(line.choices.length) % line.choices.length];
      if (pick.effects) effects.push(pick.effects);
      queue.unshift(...(pick.reply ?? []));
    }
  }
  if (shown === 0) throw new Error(`scene ${sceneId} showed no lines`);
  return finishScene(career, sceneId, effects);
}

function result(m: Mission, round: number, won: boolean): MatchResult {
  const opponentId = m.rounds?.[round]?.opponent ?? 'leo-brandt';
  const best3 = m.rounds?.[round]?.format === 'short3';
  // A win meets every objective; a loss meets none.
  return {
    opponentId,
    won,
    sets: won ? (best3 ? [[4, 2], [4, 3]] : [[4, 2]]) : best3 ? [[1, 4], [0, 4]] : [[1, 4]],
    surface: 'hard',
    aces: won ? 5 : 0,
    doubleFaults: 0,
    perfectShots: won ? 10 : 0,
    winners: won ? 10 : 0,
  };
}

function playMission(career: Career, m: Mission, strat: Strategy): Career {
  let c = startMission(career, m.id);
  if (m.scene) {
    c = watch(c, m.scene, strat);
    const done = completeSceneMission(c, m.id);
    if (!done) throw new Error(`scene mission ${m.id} did not complete`);
    return done.career;
  }
  c = watch(c, m.intro, strat);
  for (let guard = 0; guard < 10; guard++) {
    const active = activeRound(c);
    if (!active) throw new Error(`no active round for ${m.id}`);
    const rec = recordStoryMatch(c, result(m, active.index, strat.win(m, active.index)));
    if (!rec) throw new Error(`recordStoryMatch failed for ${m.id}`);
    c = rec.career;
    c = watch(c, rec.step.scene, strat);
    if (rec.step.kind === 'outro') return c;
  }
  throw new Error(`mission ${m.id} never ended`);
}

function playStory(strat: Strategy, sides: boolean): { career: Career; steps: number } {
  let c = fresh();
  let steps = 0;
  while (c.story.chapter < STORY_COMPLETE && steps < 200) {
    if (sides) for (const s of openSideMissions(c)) { c = playMission(c, s, strat); steps++; }
    const m = currentMainMission(c);
    if (!m) throw new Error(`stuck in chapter ${c.story.chapter}`);
    if (missionStatus(c, m) !== 'available') throw new Error(`${m.id} is ${missionStatus(c, m)}`);
    c = playMission(c, m, strat);
    steps++;
    // Every save along the way survives a reload.
    const reloaded = sanitizeCareer(JSON.parse(JSON.stringify(c)));
    if (!reloaded || JSON.stringify(reloaded.story) !== JSON.stringify(c.story)) throw new Error(`story changed on reload after ${m.id}`);
  }
  return { career: c, steps };
}

{
  const winAll = playStory({ win: () => true, choose: () => 0 }, true);
  check('win everything: the story completes', winAll.career.story.chapter === STORY_COMPLETE, `${winAll.steps} missions`);
  check('win everything: every main mission won', MISSIONS.filter((m) => m.kind === 'main').every((m) => missionStatus(winAll.career, m) === 'done'));
  check('win everything: 6 tournament titles', winAll.career.record.tournamentsWon === 6, `${winAll.career.record.tournamentsWon}`);
  check('win everything: 2 international titles', winAll.career.record.internationalTitles === 2);
  check('win everything: the legend unlocks', winAll.career.unlockedPlayers.includes('augustin-duval'));
  check('story complete unlocks Isabella Cruz', winAll.career.unlockedPlayers.includes('isabella-cruz'));
  check('win everything: the Crown outfit is owned', winAll.career.ownedItems.includes('outfit-crown'));
  check('win everything: sponsor racket from the first choice', winAll.career.ownedItems.includes('racket-volt') && !winAll.career.ownedItems.includes('outfit-northline'));
  check('win everything: number one flag', winAll.career.story.flags.number1 === 1);
  check('win everything: levelled up a lot', winAll.career.level >= 15, `level ${winAll.career.level}`);
  const sidesPlayed = MISSIONS.filter((m) => m.kind === 'side' && winAll.career.story.completedMissions.includes(m.id)).length;
  check('win everything: most side missions became available and were played', sidesPlayed >= 13, `${sidesPlayed}`);

  const loseAll = playStory({ win: () => false, choose: (n) => n - 1 }, true);
  check('lose everything: the story still completes', loseAll.career.story.chapter === STORY_COMPLETE, `${loseAll.steps} missions`);
  check('lose everything: no titles', loseAll.career.record.tournamentsWon === 0);
  check('lose everything: failed missions can be retried', MISSIONS.filter((m) => loseAll.career.story.failedMissions.includes(m.id)).every((m) => canPlay(loseAll.career, m)));
  check('lose everything: still earns XP', loseAll.career.level > 3, `level ${loseAll.career.level}`);
  check('lose everything: Northline from the last choice', loseAll.career.ownedItems.includes('outfit-northline'));
  check('lose everything: the Solaris path brings Rosa back', loseAll.career.story.flags.solaris === 1 && loseAll.career.story.flags.rosaBack === 1);

  let seed = 7;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
  let allDone = true;
  for (let i = 0; i < 40; i++) {
    const run = playStory({ win: () => rnd() < 0.55, choose: (n) => Math.floor(rnd() * n) }, rnd() < 0.5);
    if (run.career.story.chapter !== STORY_COMPLETE) allDone = false;
  }
  check('40 random careers all reach the ending', allDone);
}

// --- Retrying and tournaments ------------------------------------------------------------------

{
  const strat = { win: () => true, choose: () => 0 };
  let c = fresh();
  c = playMission(c, mission('c1-arrival') as Mission, strat);
  const tryout = mission('c1-tryout') as Mission;
  const lose = playMission(c, tryout, { win: () => false, choose: () => 0 });
  check('a failed main mission still moves the story on', missionStatus(lose, mission('c1-drills') as Mission) === 'available');
  check('a failed mission is marked failed', missionStatus(lose, tryout) === 'failed');
  const xpBefore = lose.level * 1000 + lose.xp;
  const retried = playMission(lose, tryout, strat);
  check('retrying and winning clears the failure', missionStatus(retried, tryout) === 'done');
  check('retrying and winning pays the reward', retried.level * 1000 + retried.xp > xpBefore);
  check('a won mission cannot be started again', startMission(retried, tryout.id) === retried);
  check('a finished mission is not playable', !canPlay(retried, tryout));

  // Tournament: semi-final won, then quit: the final is still next.
  let t = fresh();
  for (const id of ['c1-arrival', 'c1-tryout', 'c1-drills', 'c1-night']) t = playMission(t, mission(id) as Mission, strat);
  const cup = mission('c1-cup') as Mission;
  t = startMission(t, cup.id);
  const semi = recordStoryMatch(t, result(cup, 0, true));
  check('a semi-final win advances to the final', semi?.step.kind === 'round' && semi.summary.stage === 'advance' && semi.summary.nextLabel === 'Final');
  const saved = sanitizeCareer(JSON.parse(JSON.stringify(semi?.career)));
  check('the round survives a reload', saved?.story.active?.round === 1);
  check('restarting the mission keeps the round', saved ? startMission(saved, cup.id).story.active?.round === 1 : false);
  const final = saved ? recordStoryMatch(saved, result(cup, 1, false)) : null;
  check('losing the final fails the mission', final?.summary.stage === 'failure' && final.career.story.chapter === 2);
  check('a lost final gives no title', final?.career.record.tournamentsWon === 0);
  check('chapter 1 closes after the cup either way', final?.summary.chapterComplete === 1);
  const lostSemi = recordStoryMatch(startMission(fresh(), 'c1-arrival'), result(cup, 0, false));
  check('no story match without an active match mission', lostSemi === null);
}

// --- Objectives ------------------------------------------------------------------------------

{
  const r: MatchResult = { opponentId: 'leo-brandt', won: false, sets: [[2, 4]], surface: 'hard', aces: 1, doubleFaults: 0, perfectShots: 3, winners: 2 };
  check('games objective counts games in a loss', objectiveMet({ kind: 'games', n: 2 }, r));
  check('perfect-shot objective', objectiveMet({ kind: 'perfect', n: 3 }, r) && !objectiveMet({ kind: 'perfect', n: 4 }, r));
  check('set objective needs a set', !objectiveMet({ kind: 'set' }, r));
  let c = fresh();
  for (const id of ['c1-arrival']) c = playMission(c, mission(id) as Mission, { win: () => true, choose: () => 0 });
  c = startMission(c, 'c1-tryout');
  const rec = recordStoryMatch(c, r);
  check('a lost match can still pass a training objective', rec?.summary.stage === 'success');
  check('the match itself still counts as a loss', rec?.career.record.losses === 1);
}

if (failures) {
  console.log(`\n${failures} story check(s) FAILED`);
  process.exit(1);
}
console.log('\nAll story checks passed.');
