/**
 * The professional tour: rankings in which everybody competes, tournaments
 * with real draws, sponsors and reputation. Pure functions over the career;
 * the save shape (TourState) is in career/career.ts.
 *
 * Anything random is seeded by the week, so reloading never changes a draw
 * or a result.
 */

import { addXp, applyMatchResult, applyUnlocks, POINTS_PER_LEVEL } from '../career/career';
import type { Career, MatchResult, Rewards, TourState, Unlock } from '../career/career';
import { overall, rosterPlayer } from '../career/roster';
import type { MissionSummary } from '../story/story';
import { ENTRY_DAYS, LEVELS, MONEY_SHARE, POINT_SHARE, eventById, eventsInWeek } from './events';
import type { TourEvent } from './events';
import { CONTRACTS, MAX_CONTRACTS, contractById, counter } from './sponsors';
import type { Contract } from './sponsors';

const withTour = (career: Career, tour: Partial<TourState>): Career => ({ ...career, tour: { ...career.tour, ...tour } });
const round1 = (n: number) => Math.round(n * 10) / 10;
export const weekOfDay = (day: number) => Math.ceil(day / 7);

/** A number in 0-1 that depends only on the text. */
function chance(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  h = Math.imul(h ^ (h >>> 15), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// --- Rankings ------------------------------------------------------------------------------

/** Where the players stand as a career begins. Duval and Cruz are legends, off the list. */
const START_RANK: Record<string, number> = {
  'zara-quinn': 1, 'celeste-moreau': 2, 'nikolai-varga': 3, 'hiro-nakamura': 4, 'viktor-holm': 6, 'lucas-ferreira': 9,
  'amara-diallo': 12, 'ingrid-halvorsen': 16, 'aria-castellane': 21, 'mateo-silva': 31, 'hana-seo': 38, 'ezra-vale': 45,
  'rafiq-haddad': 120, 'elin-sundqvist': 140, 'diego-fuentes': 165, 'jun-takeda': 190, 'sofia-marchetti': 230,
  'leo-brandt': 610, 'pippa-lowe': 680, 'nia-okafor': 740, 'kai-moana': 800, 'tomas-reyes': 905,
};
export const RANKED = Object.keys(START_RANK);

const LAST_RANK = 1500;
/** Points a ranking takes, and the ranking points are worth. Thousands of unseen players fill the gaps. */
export const pointsFor = (rank: number) => 10000 * rank ** -0.85;
const rankFor = (points: number) => Math.min(LAST_RANK, Math.max(1, Math.round((10000 / points) ** (1 / 0.85))));

/** Points fade a little every week, for everybody. */
const FADE = 0.96;

/** What a player is worth over a season. Aria climbs along with the story. */
function form(id: string, chapter: number): number {
  const climb = id === 'aria-castellane' ? [21, 21, 21, 18, 12, 8, 5][Math.min(6, chapter - 1)] : START_RANK[id];
  return pointsFor(climb);
}

export const pointsOf = (career: Career, id: string) => career.tour.points[id] ?? pointsFor(START_RANK[id]);
const topRival = (career: Career) => Math.max(...RANKED.map((id) => pointsOf(career, id)));

/**
 * Number one belongs to the story: it is won by beating Zara in chapter 6,
 * and held until the story ends. From then on it is up for grabs.
 */
function clampMine(career: Career, points: number): number {
  const isNumber1 = (career.story.flags.number1 ?? 0) >= 1;
  if (career.story.chapter >= 7) return points;
  const top = topRival(career);
  return isNumber1 ? Math.max(points, top * 1.03) : Math.min(points, top * 0.97);
}

function addPoints(career: Career, points: number): Career {
  return withTour(career, { mine: round1(clampMine(career, career.tour.mine + points)) });
}

export type RankRow = { id: string; name: string; rank: number; points: number; you: boolean; moved: number };

/** The ranking list: the players of the collection, and you once you have points. */
export function rankings(career: Career): RankRow[] {
  const { mine, lastRanks } = career.tour;
  const rows = RANKED.map((id) => {
    const p = rosterPlayer(id);
    return { id, name: p ? `${p.firstName} ${p.lastName}` : id, points: pointsOf(career, id), you: false };
  });
  if (mine > 0) rows.push({ id: 'you', name: career.identity.nickname || career.identity.firstName, points: mine, you: true });
  rows.sort((a, b) => b.points - a.points || a.id.localeCompare(b.id));
  let above = 0;
  return rows.map((r) => {
    const rank = above === 0 ? 1 : Math.max(above + 1, rankFor(r.points));
    above = rank;
    return { ...r, points: Math.round(r.points), rank, moved: lastRanks[r.id] ? lastRanks[r.id] - rank : 0 };
  });
}

/** Your world ranking, or null before you have earned a point. */
export const worldRank = (career: Career): number | null => rankings(career).find((r) => r.you)?.rank ?? null;

/** A week goes by: points fade, and everybody else plays too. */
export function tourWeek(career: Career, week: number): Career {
  const lastRanks = Object.fromEntries(rankings(career).map((r) => [r.id, r.rank]));
  const points: Record<string, number> = {};
  for (const id of RANKED) {
    // Fading and earning balance out over time; week by week, form swings.
    const worth = form(id, career.story.chapter);
    const usual = 0.048 * chance(`${week}:${id}`);
    const bigWeek = chance(`${week}:${id}:big`) < 0.08 ? 0.2 : 0;
    points[id] = round1(pointsOf(career, id) * FADE + worth * (usual + bigWeek));
  }
  const next = withTour(career, { points, lastRanks });
  let paid = withTour(next, { mine: round1(clampMine(next, next.tour.mine * FADE)) });
  for (const signed of career.tour.contracts) paid = { ...paid, money: paid.money + (contractById(signed.id)?.weekly ?? 0) };
  return withTour(paid, {
    contracts: paid.tour.contracts.filter((s) => week - s.week < (contractById(s.id)?.weeks ?? 0)),
  });
}

/** Points for winning an ordinary match: small, and more against better players. */
export function freeWinPoints(career: Career, result: MatchResult): Career {
  const p = rosterPlayer(result.opponentId);
  return result.won && p ? addPoints(career, round1(1 + Math.max(0, overall(p.attributes) - 35) / 12)) : career;
}

/** Where each big story event lifts you: [mission, if won, if lost]. Matches what the story says. */
const MILESTONES: [string, number, number][] = [
  ['c1-cup', 760, 980], ['c2-regional', 330, 520], ['c3-open', 130, 210], ['c4-qualifier', 95, 150],
  ['c4-lumiere', 24, 48], ['c5-harbour', 8, 13], ['c6-crown', 2, 4],
];

/** Credit story results to the ranking, each once. */
function creditStory(career: Career): Career {
  const { completedMissions: done, failedMissions: failed, flags } = career.story;
  let next = career;
  const credit = (key: string, points: number) => {
    if (next.tour.credited.includes(key)) return;
    next = withTour(next, { credited: [...next.tour.credited, key], mine: Math.max(next.tour.mine, points) });
    next = withTour(next, { mine: round1(clampMine(next, next.tour.mine)) });
  };
  for (const [id, won, lost] of MILESTONES) {
    if (!done.includes(id)) continue;
    const success = !failed.includes(id);
    credit(`${id}:${success ? 'won' : 'lost'}`, pointsFor(success ? won : lost));
  }
  if ((flags.number1 ?? 0) >= 1) credit('number1', topRival(next) * 1.05);
  return next;
}

// --- Reputation ------------------------------------------------------------------------------

/** 0-100, from everything you have done. Sponsors care. */
export function reputation(career: Career): number {
  const r = career.record;
  const rank = worldRank(career);
  const standing = rank === null ? 0 : Math.max(0, 40 * (1 - Math.log(rank) / Math.log(LAST_RANK)));
  return Math.min(100, Math.round(standing + Math.min(20, r.wins * 0.5) + Math.min(24, r.tournamentsWon * 3) + Math.min(16, r.internationalTitles * 4)));
}

export function reputationLabel(value: number): string {
  if (value >= 85) return 'Legend';
  if (value >= 65) return 'Superstar';
  if (value >= 45) return 'Contender';
  if (value >= 28) return 'Tour regular';
  if (value >= 14) return 'Rising name';
  if (value >= 5) return 'Local favourite';
  return 'Unknown';
}

// --- Tournaments --------------------------------------------------------------------------------

const YOU = 'you';
export const roundsIn = (event: TourEvent) => Math.log2(LEVELS[event.level].draw);
/** "Final", "Semi-final"... for a round counted from 0. */
export const roundLabel = (event: TourEvent, round: number) =>
  ['Final', 'Semi-final', 'Quarter-final'][roundsIn(event) - 1 - round] ?? `Round ${round + 1}`;

/** The draw of an event: you first, then players of the right strength, the same all week. */
export function drawFor(event: TourEvent, week: number): string[] {
  const { draw, field } = LEVELS[event.level];
  const seed = `${event.id}@${week}`;
  const able = RANKED.filter((id) => {
    const p = rosterPlayer(id);
    const o = p ? overall(p.attributes) : 0;
    return o >= field[0] && o <= field[1];
  });
  return [YOU, ...able.sort((a, b) => chance(seed + a) - chance(seed + b)).slice(0, draw - 1)];
}

/** Who wins between two other players: usually the stronger, not always. */
function winnerOf(a: string, b: string, seed: string): string {
  const o = (id: string) => overall(rosterPlayer(id)!.attributes);
  return chance(`${seed}:${a}:${b}`) < 1 / (1 + 10 ** ((o(b) - o(a)) / 14)) ? a : b;
}

/**
 * The bracket round by round: who is still in at the start of each. You are
 * assumed to win until `out`, the round you lost, if any.
 */
export function bracket(draw: string[], seed: string, out: number | null = null): string[][] {
  const rounds = [draw];
  for (let r = 0; rounds[r].length > 1; r++) {
    const now = rounds[r];
    const next: string[] = [];
    for (let i = 0; i < now.length; i += 2) {
      const [a, b] = [now[i], now[i + 1]];
      if (a === YOU) next.push(out === r ? b : YOU);
      else next.push(winnerOf(a, b, `${seed}:${r}`));
    }
    rounds.push(next);
  }
  return rounds;
}

export type EntryState = 'open' | 'later' | 'over' | 'played' | 'rank' | 'busy' | 'story';

/** Whether you can enter an event in a given week, and if not, why. */
export function entryState(career: Career, event: TourEvent, week: number): EntryState {
  const { day } = career.world;
  const { entryRank } = LEVELS[event.level];
  const rank = worldRank(career);
  if (career.tour.entered.includes(`${event.id}@${week}`)) return 'played';
  // The story's Summer Cup is your first tournament.
  if (!career.story.completedMissions.includes('c1-cup')) return 'story';
  const now = weekOfDay(day);
  const today = ((day - 1) % 7) + 1;
  if (week < now || (week === now && today > ENTRY_DAYS[ENTRY_DAYS.length - 1])) return 'over';
  if (entryRank !== null && (rank === null || rank > entryRank)) return 'rank';
  if (week > now || today < ENTRY_DAYS[0]) return 'later';
  return career.tour.active ? 'busy' : 'open';
}

export function enterEvent(career: Career, eventId: string): Career {
  const event = eventById(eventId);
  const week = weekOfDay(career.world.day);
  if (!event || !eventsInWeek(week).includes(event) || entryState(career, event, week) !== 'open') return career;
  return withTour(career, {
    active: { eventId, week, draw: drawFor(event, week), round: 0 },
    entered: [...career.tour.entered, `${eventId}@${week}`].slice(-60),
  });
}

/** The tournament you are in, and your next match in it. */
export function activeEvent(career: Career) {
  const a = career.tour.active;
  const event = a ? eventById(a.eventId) : undefined;
  if (!a || !event) return null;
  const rounds = bracket(a.draw, `${a.eventId}@${a.week}`);
  const opponent = rounds[a.round]?.[1];
  if (!opponent || !rosterPlayer(opponent)) return null;
  const final = a.round === roundsIn(event) - 1;
  return { event, week: a.week, round: a.round, rounds, opponent, final, format: final ? ('short3' as const) : ('short' as const) };
}

/** Close the tournament with this many rounds won: points, prize money, XP and the history books. */
function finishEvent(career: Career): { career: Career; points: number; money: number; xp: number; champion: string } {
  const a = career.tour.active!;
  const event = eventById(a.eventId)!;
  const level = LEVELS[event.level];
  const total = roundsIn(event);
  const won = a.round >= total;
  const share = MONEY_SHARE[total - a.round];
  const points = round1(level.points * POINT_SHARE[total - a.round]);
  const money = Math.round(level.money * share);
  const xp = Math.round(level.xp * share);
  const champion = won ? YOU : bracket(a.draw, `${a.eventId}@${a.week}`, a.round)[total][0];
  const big = event.level === 'masters' || event.level === 'major';
  let next: Career = {
    ...career,
    money: career.money + money,
    record: won
      ? { ...career.record, tournamentsWon: career.record.tournamentsWon + 1, internationalTitles: career.record.internationalTitles + (big ? 1 : 0) }
      : career.record,
    story: won ? { ...career.story, flags: { ...career.story.flags, [`title-${event.level}`]: 1 } } : career.story,
  };
  next = addPoints(next, points);
  next = withTour(next, {
    active: null,
    history: [...next.tour.history, { eventId: event.id, week: a.week, result: won ? 'Champion' : roundLabel(event, a.round), champion, points, money }].slice(-60),
  });
  return { career: addXp(next, xp).career, points, money, xp, champion };
}

/** A tournament match has been played. Null if there is no tournament under way. */
export function recordTourMatch(
  career: Career,
  result: MatchResult,
  now = new Date(),
): { career: Career; rewards: Rewards; summary: MissionSummary } | null {
  const active = activeEvent(career);
  if (!active || active.opponent !== result.opponentId) return null;
  const { event, round } = active;
  const played = applyMatchResult(career, result, now);
  const base = { missionId: `tour:${event.id}`, title: event.name, items: [], objectives: [] };
  const moved = result.won ? withTour(played.career, { active: { ...career.tour.active!, round: round + 1 } }) : played.career;
  if (result.won && !active.final) {
    return {
      career: moved,
      rewards: played.rewards,
      summary: { ...base, stage: 'advance', nextLabel: roundLabel(event, round + 1), xp: 0, money: 0 },
    };
  }
  const done = finishEvent(moved);
  const unlocked = applyUnlocks(done.career);
  const after = unlocked.career;
  const levelsGained = after.level - career.level;
  return {
    career: after,
    rewards: {
      xp: played.rewards.xp + done.xp,
      money: played.rewards.money + done.money,
      levelsGained,
      devPointsGained: levelsGained * POINTS_PER_LEVEL,
      unlocks: [...played.rewards.unlocks, ...unlocked.unlocks],
      before: { level: career.level, xp: career.xp },
      after: { level: after.level, xp: after.xp },
    },
    summary: {
      ...base,
      stage: result.won ? 'success' : 'failure',
      xp: done.xp,
      money: done.money,
      titleWon: result.won ? event.name : undefined,
      tour: { points: done.points, champion: result.won ? null : playerName(done.champion) },
    },
  };
}

/** Leave a tournament early. You keep what you had earned by then. */
export function withdraw(career: Career): Career {
  return career.tour.active ? applyUnlocks(finishEvent(career).career).career : career;
}

export function playerName(id: string): string {
  const p = rosterPlayer(id);
  return p ? `${p.firstName} ${p.lastName}` : id;
}

// --- Sponsors -----------------------------------------------------------------------------------------

/** Sponsors start calling once the story has introduced them. */
export const sponsorsOpen = (career: Career) => career.story.completedMissions.includes('c2-offers');
export const contractDone = (career: Career, id: string) => (career.story.flags[`deal-${id}`] ?? 0) >= 1;

export function contractProgress(career: Career, id: string): { have: number; need: number; done: boolean } | null {
  const c = contractById(id);
  const signed = career.tour.contracts.find((s) => s.id === id);
  if (!c || !signed) return null;
  if (c.goal.kind === 'rank') {
    const rank = worldRank(career);
    const done = rank !== null && rank <= c.goal.n;
    return { have: done ? 1 : 0, need: 1, done };
  }
  const have = Math.max(0, Math.min(c.goal.n, counter(career, c.goal) - signed.from));
  return { have, need: c.goal.n, done: have >= c.goal.n };
}

/** The brand you chose in the story pays half as much again to sign. */
export function signingBonus(career: Career, c: Contract): number {
  const chosen = { volt: 1, northline: 2 }[c.brand];
  return chosen !== undefined && career.story.flags.sponsor === chosen ? Math.round(c.signing * 1.5) : c.signing;
}

export type OfferState = 'signed' | 'done' | 'open' | 'full' | 'reputation' | 'after';

export function offerState(career: Career, c: Contract): OfferState {
  if (career.tour.contracts.some((s) => s.id === c.id)) return 'signed';
  if (contractDone(career, c.id)) return 'done';
  if (c.after && !contractDone(career, c.after)) return 'after';
  if (reputation(career) < c.reputation) return 'reputation';
  return career.tour.contracts.length >= MAX_CONTRACTS ? 'full' : 'open';
}

export function sign(career: Career, id: string): Career {
  const c = contractById(id);
  if (!c || !sponsorsOpen(career) || offerState(career, c) !== 'open') return career;
  // The signing fee is paid once, so letting a deal run out and signing again is not a way to earn.
  const fee = career.tour.fees.includes(id) ? 0 : signingBonus(career, c);
  return withTour(
    { ...career, money: career.money + fee },
    {
      contracts: [...career.tour.contracts, { id, week: weekOfDay(career.world.day), from: counter(career, c.goal) }],
      fees: fee ? [...career.tour.fees, id] : career.tour.fees,
    },
  );
}

/** Pay every contract whose goal has been reached. */
function payContracts(career: Career): Career {
  let next = career;
  for (const { id } of career.tour.contracts) {
    const c = contractById(id);
    if (!c || !contractProgress(next, id)?.done) continue;
    next = {
      ...next,
      money: next.money + c.bonus,
      ownedItems: c.item && !next.ownedItems.includes(c.item) ? [...next.ownedItems, c.item] : next.ownedItems,
      story: { ...next.story, flags: { ...next.story.flags, [`deal-${id}`]: 1 } },
      tour: { ...next.tour, contracts: next.tour.contracts.filter((s) => s.id !== id) },
    };
  }
  return next;
}

/** After any change: credit the story's results and pay finished contracts. */
export function settleTour(career: Career): Career {
  return payContracts(creditStory(career));
}

/** What sponsors paid for in this change, for the rewards screen. */
export function sponsorNews(before: Career, after: Career): { contracts: Contract[]; unlocks: Unlock[] } {
  const contracts = CONTRACTS.filter((c) => contractDone(after, c.id) && !contractDone(before, c.id));
  return { contracts, unlocks: contracts.flatMap((c): Unlock[] => (c.item ? [{ kind: 'item', id: c.item }] : [])) };
}
