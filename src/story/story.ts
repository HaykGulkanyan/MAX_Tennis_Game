/**
 * The story manager: pure rules, career in, new career out, like career.ts.
 *
 *  - Which missions are open, done, failed or locked.
 *  - Conditions on lines and missions (flags, bonds, results).
 *  - Applying a scene's choices, and a finished mission's rewards.
 *  - Recording a story match: the next round of a tournament, or the end of
 *    the mission, its rewards, and the next chapter.
 *
 * A failed mission is still finished: the main road moves on (people react
 * to the loss), and the mission can be retried later for its full reward.
 */

import { POINTS_PER_LEVEL, addXp, applyMatchResult, applyUnlocks } from '../career/career';
import type { Career, MatchResult, Rewards, Unlock } from '../career/career';
import { item } from '../career/catalog';
import { BOND_MAX, storyCharacter } from './characters';
import { MISSIONS, STORY_COMPLETE, mainMissions, mission } from './missions';
import type { Cond, Effects, Line, Mission, Objective, Reward, Round } from './types';

// --- Conditions --------------------------------------------------------------------

/** What conditions are checked against: the career plus choices not yet saved. */
export type StoryView = {
  flags: Record<string, number>;
  bonds: Record<string, number>;
  completed: string[];
  failed: string[];
  beaten: string[];
};

export function bondOf(career: Career, id: string): number {
  return career.story.bonds[id] ?? storyCharacter(id)?.startBond ?? 0;
}

/** The career as conditions see it, with pending effects (choices made in the scene playing) applied. */
export function storyView(career: Career, pending: Effects[] = []): StoryView {
  const flags = { ...career.story.flags };
  const bonds: Record<string, number> = {};
  const bond = (id: string) => bonds[id] ?? bondOf(career, id);
  for (const e of pending) {
    Object.assign(flags, e.flags ?? {});
    for (const [id, d] of Object.entries(e.bonds ?? {})) bonds[id] = clampBond(bond(id) + d);
  }
  return {
    flags,
    bonds: new Proxy(bonds, { get: (t, id: string) => t[id] ?? bondOf(career, id) }),
    completed: career.story.completedMissions,
    failed: career.story.failedMissions,
    beaten: career.record.beaten,
  };
}

const clampBond = (v: number) => Math.max(0, Math.min(BOND_MAX, Math.round(v)));

const inRange = (v: number, min?: number, max?: number) => (min === undefined || v >= min) && (max === undefined || v <= max);

export function check(cond: Cond, view: StoryView): boolean {
  if ('flag' in cond) return inRange(view.flags[cond.flag] ?? 0, cond.min, cond.max);
  if ('bond' in cond) return inRange(view.bonds[cond.bond] ?? 0, cond.min, cond.max);
  if ('won' in cond) return view.completed.includes(cond.won) && !view.failed.includes(cond.won);
  if ('lost' in cond) return view.failed.includes(cond.lost);
  if ('done' in cond) return view.completed.includes(cond.done);
  if ('beat' in cond) return view.beaten.includes(cond.beat);
  if ('not' in cond) return !check(cond.not, view);
  return cond.any.some((c) => check(c, view));
}

export function checkAll(conds: Cond[] | undefined, view: StoryView): boolean {
  return !conds || conds.every((c) => check(c, view));
}

export function lineVisible(line: Line, view: StoryView): boolean {
  return checkAll(line.if, view);
}

/** Fill in {first}, {last}, {name} and {nick}. */
export function fillText(text: string, career: Career): string {
  const { firstName, lastName, nickname } = career.identity;
  return text
    .replace(/\{first\}/g, firstName)
    .replace(/\{last\}/g, lastName || firstName)
    .replace(/\{name\}/g, lastName ? `${firstName} ${lastName}` : firstName)
    .replace(/\{nick\}/g, nickname || firstName);
}

// --- Effects -----------------------------------------------------------------------------

export function applyEffects(career: Career, effects: Effects[]): Career {
  if (!effects.length) return career;
  const flags = { ...career.story.flags };
  const bonds = { ...career.story.bonds };
  let money = career.money;
  for (const e of effects) {
    Object.assign(flags, e.flags ?? {});
    for (const [id, d] of Object.entries(e.bonds ?? {})) bonds[id] = clampBond((bonds[id] ?? bondOf(career, id)) + d);
    money += e.money ?? 0;
  }
  return { ...career, money: Math.max(0, money), story: { ...career.story, flags, bonds } };
}

/** A scene has been watched: its choices are saved and it joins the gallery. */
export function finishScene(career: Career, sceneId: string, effects: Effects[]): Career {
  const next = applyEffects(career, effects);
  const seen = next.story.seenScenes.includes(sceneId) ? next.story.seenScenes : [...next.story.seenScenes, sceneId];
  return { ...next, story: { ...next.story, seenScenes: seen } };
}

// --- Mission state -------------------------------------------------------------------------

export type MissionStatus = 'locked' | 'available' | 'active' | 'done' | 'failed';

export function missionStatus(career: Career, m: Mission): MissionStatus {
  const s = career.story;
  if (s.active?.missionId === m.id) return 'active';
  if (s.completedMissions.includes(m.id)) return s.failedMissions.includes(m.id) ? 'failed' : 'done';
  if (m.chapter > s.chapter) return 'locked';
  if (m.kind === 'main') {
    // In order: the first unfinished main mission of its chapter is open.
    const first = mainMissions(m.chapter).find((x) => !s.completedMissions.includes(x.id));
    return first?.id === m.id ? 'available' : 'locked';
  }
  return checkAll(m.requires, storyView(career)) ? 'available' : 'locked';
}

/** The next mission on the main road, or undefined once the story is complete. */
export function currentMainMission(career: Career): Mission | undefined {
  return mainMissions(career.story.chapter).find((m) => !career.story.completedMissions.includes(m.id));
}

export function isStoryComplete(career: Career): boolean {
  return career.story.chapter >= STORY_COMPLETE;
}

/** Side missions open right now (not yet played), in chapter order. */
export function openSideMissions(career: Career): Mission[] {
  return MISSIONS.filter((m) => m.kind === 'side' && missionStatus(career, m) === 'available');
}

export function canPlay(career: Career, m: Mission): boolean {
  const status = missionStatus(career, m);
  return status === 'available' || status === 'active' || status === 'failed';
}

/** Start (or continue) a mission. A tournament already under way keeps its round. */
export function startMission(career: Career, id: string): Career {
  const m = mission(id);
  if (!m || !canPlay(career, m)) return career;
  if (career.story.active?.missionId === id) return career;
  return { ...career, story: { ...career.story, active: { missionId: id, round: 0 } } };
}

/** The match the active mission wants next. */
export function activeRound(career: Career): { mission: Mission; round: Round; index: number } | null {
  const a = career.story.active;
  const m = a ? mission(a.missionId) : undefined;
  const round = m?.rounds?.[a?.round ?? 0];
  return m && round && a ? { mission: m, round, index: a.round } : null;
}

export function seeChapterCard(career: Career): Career {
  if (career.story.chapterSeen >= career.story.chapter) return career;
  return { ...career, story: { ...career.story, chapterSeen: career.story.chapter } };
}

// --- Objectives ------------------------------------------------------------------------------

export function objectiveMet(o: Objective, r: MatchResult): boolean {
  switch (o.kind) {
    case 'win':
      return r.won;
    case 'games':
      return r.sets.reduce((s, [g]) => s + g, 0) >= o.n;
    case 'set':
      return r.sets.some(([a, b]) => a > b);
    case 'aces':
      return r.aces >= o.n;
    case 'perfect':
      return r.perfectShots >= o.n;
    case 'winners':
      return r.winners >= o.n;
  }
}

export function describeObjective(o: Objective): string {
  switch (o.kind) {
    case 'win':
      return 'Win the match';
    case 'games':
      return `Win at least ${o.n} games`;
    case 'set':
      return 'Win at least one set';
    case 'aces':
      return `Serve ${o.n} ace${o.n === 1 ? '' : 's'}`;
    case 'perfect':
      return `Hit ${o.n} perfect shots`;
    case 'winners':
      return `Hit ${o.n} winners`;
  }
}

export function objectivesOf(m: Mission): Objective[] {
  if (m.tournament || !m.objectives?.length) return [{ kind: 'win' }];
  return m.objectives;
}

// --- Finishing missions ----------------------------------------------------------------------

/** The story part of the rewards screen. Its XP and money are included in the totals. */
export type MissionSummary = {
  missionId: string;
  title: string;
  stage: 'advance' | 'success' | 'failure';
  /** The next round, when a tournament goes on: "Final". */
  nextLabel?: string;
  xp: number;
  money: number;
  items: string[];
  objectives: { label: string; met: boolean }[];
  /** The title won, for tournaments. */
  titleWon?: string;
  /** Set when this mission closed a chapter. */
  chapterComplete?: number;
  /** Tour tournaments: ranking points earned, and who won it if you did not. */
  tour?: { points: number; champion: string | null };
};

export type MissionDone = {
  career: Career;
  xp: number;
  money: number;
  items: string[];
  unlocks: Unlock[];
  chapterComplete?: number;
};

function grantedItems(reward: Partial<Reward>, career: Career): string[] {
  const view = storyView(career);
  return (reward.items ?? [])
    .filter((i) => typeof i === 'string' || checkAll(i.if, view))
    .map((i) => (typeof i === 'string' ? i : i.id))
    .filter((id) => !!item(id) && !career.ownedItems.includes(id));
}

/**
 * Close a mission: record it, give its reward (or its consolation, the first
 * time it fails), count a tournament title, and open the next chapter if this
 * was the last mission of the current one.
 */
export function completeMission(career: Career, id: string, success: boolean): MissionDone {
  const m = mission(id);
  if (!m) return { career, xp: 0, money: 0, items: [], unlocks: [] };
  const s = career.story;
  const before = s.completedMissions.includes(id);
  const wasFailed = s.failedMissions.includes(id);
  // Rewards once: on the first success, or a consolation on the first failure.
  let reward: Partial<Reward> = {};
  if (success && (!before || wasFailed)) reward = m.reward;
  else if (!success && !before) reward = { xp: Math.round(m.reward.xp / 3), money: 0, ...m.consolation };

  const completed = before ? s.completedMissions : [...s.completedMissions, id];
  const failed = success ? s.failedMissions.filter((x) => x !== id) : wasFailed || before ? s.failedMissions : [...s.failedMissions, id];

  // The chapter closes when its last main mission is finished, either way.
  const lastMain = mainMissions(m.chapter).at(-1);
  const closes = m.kind === 'main' && m.chapter === s.chapter && lastMain?.id === id;
  const chapter = closes ? Math.min(STORY_COMPLETE, s.chapter + 1) : s.chapter;

  let next: Career = {
    ...career,
    story: {
      ...s,
      chapter,
      completedMissions: completed,
      failedMissions: failed,
      active: s.active?.missionId === id ? null : s.active,
    },
  };
  next = applyEffects(next, [{ bonds: reward.bonds, flags: reward.flags, money: reward.money ?? 0 }]);
  const items = grantedItems(reward, next);
  if (items.length) next = { ...next, ownedItems: [...next.ownedItems, ...items] };

  // A tournament won is a title.
  if (success && m.tournament && (!before || wasFailed)) {
    next = {
      ...next,
      record: {
        ...next.record,
        tournamentsWon: next.record.tournamentsWon + 1,
        internationalTitles: next.record.internationalTitles + (m.tournament.level === 'international' ? 1 : 0),
      },
    };
  }
  const xp = reward.xp ?? 0;
  next = addXp(next, xp).career;
  const unlocked = applyUnlocks(next);
  return {
    career: unlocked.career,
    xp,
    money: reward.money ?? 0,
    items,
    unlocks: [...items.map((i): Unlock => ({ kind: 'item', id: i })), ...unlocked.unlocks],
    chapterComplete: closes ? m.chapter : undefined,
  };
}

/** Rewards for the rewards screen, from the career before and after. */
function rewardsBetween(before: Career, after: Career, xp: number, money: number, unlocks: Unlock[]): Rewards {
  const levelsGained = after.level - before.level;
  return {
    xp,
    money,
    levelsGained,
    devPointsGained: levelsGained * POINTS_PER_LEVEL,
    unlocks,
    before: { level: before.level, xp: before.xp },
    after: { level: after.level, xp: after.xp },
  };
}

export type StoryStep =
  /** Play the next round of the tournament, after this scene if there is one. */
  | { kind: 'round'; scene?: string }
  /** The mission is over: play this scene, then back to the story. */
  | { kind: 'outro'; scene?: string };

/**
 * A story match has finished. Records it as a career match, then moves the
 * mission on: the next round of a tournament, or the end of the mission.
 */
export function recordStoryMatch(
  career: Career,
  result: MatchResult,
  now = new Date(),
): { career: Career; rewards: Rewards; summary: MissionSummary; step: StoryStep } | null {
  const active = activeRound(career);
  if (!active) return null;
  const { mission: m, index } = active;
  const played = applyMatchResult(career, result, now);
  const rounds = m.rounds ?? [];
  const objectives = objectivesOf(m);
  const met = objectives.map((o) => ({ label: describeObjective(o), met: objectiveMet(o, result) }));

  // A tournament round won, with more to come.
  if (m.tournament && result.won && index < rounds.length - 1) {
    const nextRound = rounds[index + 1];
    const next: Career = { ...played.career, story: { ...played.career.story, active: { missionId: m.id, round: index + 1 } } };
    return {
      career: next,
      rewards: played.rewards,
      summary: { missionId: m.id, title: m.title, stage: 'advance', nextLabel: nextRound.label, xp: 0, money: 0, items: [], objectives: met },
      step: { kind: 'round', scene: nextRound.scene },
    };
  }

  const success = m.tournament ? result.won : met.every((o) => o.met);
  const done = completeMission(played.career, m.id, success);
  const rewards = rewardsBetween(
    career,
    done.career,
    played.rewards.xp + done.xp,
    played.rewards.money + done.money,
    [...played.rewards.unlocks, ...done.unlocks],
  );
  return {
    career: done.career,
    rewards,
    summary: {
      missionId: m.id,
      title: m.title,
      stage: success ? 'success' : 'failure',
      xp: done.xp,
      money: done.money,
      items: done.items,
      objectives: met,
      titleWon: success && m.tournament ? m.tournament.name : undefined,
      chapterComplete: done.chapterComplete,
    },
    step: { kind: 'outro', scene: success ? m.outro?.success : m.outro?.failure },
  };
}

/** A scene-only mission has been watched (its choices already saved). */
export function completeSceneMission(career: Career, id: string): { career: Career; rewards: Rewards; summary: MissionSummary } | null {
  const m = mission(id);
  if (!m || !m.scene) return null;
  const done = completeMission(career, id, true);
  return {
    career: done.career,
    rewards: rewardsBetween(career, done.career, done.xp, done.money, done.unlocks),
    summary: {
      missionId: id,
      title: m.title,
      stage: 'success',
      xp: done.xp,
      money: done.money,
      items: done.items,
      objectives: [],
      chapterComplete: done.chapterComplete,
    },
  };
}
