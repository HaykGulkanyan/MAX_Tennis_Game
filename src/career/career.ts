/**
 * The career: who you are, how good you are, and everything you have done.
 *
 * One plain JSON object, saved by career/save.ts. Every function here is pure
 * (career in, new career out) so the rules are testable headless and the save
 * can never be half-updated. Anything loaded from storage goes through
 * `sanitizeCareer`, which repairs what it can and never throws.
 */

import { DEFAULT_AVATAR, sanitizeAvatar } from '../game/avatar';
import type { Avatar } from '../game/avatar';
import { SHIRT_COLORS } from '../game/constants';
import { ATTRIBUTE_KEYS, sanitizeAttributes } from '../game/rules';
import type { AttributeKey, Attributes, Surface } from '../game/rules';
import { VENUES } from '../game/venues';
import type { Venue } from '../game/venues';
import { ITEMS, MAX_AGE, MIN_AGE, PLAYSTYLES, PLAYSTYLE_INFO, STARTER_ITEMS, item } from './catalog';
import type { Playstyle } from './catalog';
import { ROSTER_PLAYERS, TIER_INFO, rosterPlayer } from './roster';
import type { Tier } from './roster';
import { isMet } from './requirements';
import type { Progress, Requirement } from './requirements';

export const CAREER_VERSION = 1;
export const MAX_LEVEL = 50;
export const ATTRIBUTE_CAP = 99;
export const POINTS_PER_LEVEL = 3;

export type Identity = {
  firstName: string;
  lastName: string;
  nickname: string;
  nationality: string;
  age: number;
};

export type CareerRecord = {
  matches: number;
  wins: number;
  losses: number;
  setsWon: number;
  setsLost: number;
  gamesWon: number;
  gamesLost: number;
  aces: number;
  doubleFaults: number;
  perfectShots: number;
  winners: number;
  streak: number;
  bestStreak: number;
  /** Roster ids beaten at least once. */
  beaten: string[];
  tournamentsWon: number;
  internationalTitles: number;
};

export type MatchLog = {
  /** ISO date. */
  date: string;
  opponentId: string;
  won: boolean;
  /** Set scores from the player's side: [[4, 2], [3, 4], ...]. */
  sets: [number, number][];
  surface: Surface;
  xp: number;
  money: number;
};

export type Career = {
  version: number;
  id: string;
  createdAt: string;
  updatedAt: string;
  identity: Identity;
  playstyle: Playstyle;
  /** Shirt colour. */
  color: string;
  avatar: Avatar;
  /** Base attributes, before equipment bonuses. */
  attributes: Attributes;
  level: number;
  /** XP into the current level. */
  xp: number;
  devPoints: number;
  money: number;
  record: CareerRecord;
  unlockedPlayers: string[];
  /** Unlocked since the player last looked at the collection. */
  newPlayers: string[];
  ownedItems: string[];
  equippedRacket: string;
  achievements: string[];
  history: MatchLog[];
  story: StoryState;
  world: WorldState;
  tour: TourState;
};

/** The professional tour: the rules live in tour/tour.ts, the save shape here. */
export type TourState = {
  /** Ranking points of the other players; one not listed still has their starting points. */
  points: Record<string, number>;
  /** Yours. 0 is unranked. */
  mine: number;
  /** Rankings a week ago, to show who moved. */
  lastRanks: Record<string, number>;
  /** Story results already counted in the ranking. */
  credited: string[];
  /** The tournament you are in. The draw starts with 'you'. */
  active: { eventId: string; week: number; draw: string[]; round: number } | null;
  /** Events entered, as "event@week". */
  entered: string[];
  history: TourLog[];
  /** Signed sponsor contracts: since which week, and the count their goal started from. */
  contracts: { id: string; week: number; from: number }[];
  /** Contracts whose signing fee has been paid. */
  fees: string[];
};

export type TourLog = { eventId: string; week: number; result: string; champion: string; points: number; money: number };

export function emptyTour(): TourState {
  return { points: {}, mine: 0, lastRanks: {}, credited: [], active: null, entered: [], history: [], contracts: [], fees: [] };
}

/** Life between matches: the rules live in world/world.ts, the save shape here. */
export type WorldState = {
  /** Days since the career began, from 1. */
  day: number;
  /** 0-100. */
  energy: number;
  city: Venue;
  /** Progress toward the next point of each trained attribute, 0-100. */
  training: Partial<Record<AttributeKey, number>>;
  /** The day of the last Sunday Showdown played; 0 for none. */
  showdownDay: number;
  /** Messages received, oldest first, with the reply sent (its index). */
  inbox: { id: string; day: number; read: boolean; reply: number | null }[];
  /** Posts that have appeared, oldest first. */
  feed: { id: string; day: number }[];
};

export function emptyWorld(): WorldState {
  return { day: 1, energy: 100, city: 'beach', training: {}, showdownDay: 0, inbox: [], feed: [] };
}

/** Story progress: the rules live in story/story.ts, the save shape here. */
export type StoryState = {
  /** 1-6; 7 once the story is complete. */
  chapter: number;
  /** The last chapter whose title card was shown. */
  chapterSeen: number;
  /** Every mission finished, successfully or not. */
  completedMissions: string[];
  /** Finished without success: can be retried. A subset of completedMissions. */
  failedMissions: string[];
  /** Choices and story facts. */
  flags: Record<string, number>;
  /** Bond with each story character, 0-10; missing means their starting bond. */
  bonds: Record<string, number>;
  /** For the scene gallery. */
  seenScenes: string[];
  /** A mission in progress: which round of its tournament is next. */
  active: { missionId: string; round: number } | null;
};

export function emptyStory(): StoryState {
  return {
    chapter: 1,
    chapterSeen: 0,
    completedMissions: [],
    failedMissions: [],
    flags: {},
    bonds: {},
    seenScenes: [],
    active: null,
  };
}

// --- Creating -------------------------------------------------------------------

export const EMPTY_RECORD: CareerRecord = {
  matches: 0,
  wins: 0,
  losses: 0,
  setsWon: 0,
  setsLost: 0,
  gamesWon: 0,
  gamesLost: 0,
  aces: 0,
  doubleFaults: 0,
  perfectShots: 0,
  winners: 0,
  streak: 0,
  bestStreak: 0,
  beaten: [],
  tournamentsWon: 0,
  internationalTitles: 0,
};

export type NewCareerInput = {
  identity: Identity;
  playstyle: Playstyle;
  color: string;
  avatar: Avatar;
};

function makeId(): string {
  const random = Math.random().toString(36).slice(2, 10);
  return `c-${Date.now().toString(36)}-${random}`;
}

export function newCareer(input: NewCareerInput, now = new Date()): Career {
  const stamp = now.toISOString();
  const career: Career = {
    version: CAREER_VERSION,
    id: makeId(),
    createdAt: stamp,
    updatedAt: stamp,
    identity: sanitizeIdentity(input.identity),
    playstyle: input.playstyle,
    color: input.color,
    avatar: { ...sanitizeAvatar(input.avatar), character: 'custom', racketModel: 'club' },
    attributes: { ...PLAYSTYLE_INFO[input.playstyle].start },
    level: 1,
    xp: 0,
    devPoints: 0,
    money: 150,
    record: { ...EMPTY_RECORD, beaten: [] },
    unlockedPlayers: [],
    newPlayers: [],
    ownedItems: [...STARTER_ITEMS],
    equippedRacket: 'racket-club',
    achievements: [],
    history: [],
    story: emptyStory(),
    world: emptyWorld(),
    tour: emptyTour(),
  };
  // Starting players and starter items.
  return applyUnlocks(career).career;
}

// --- Validation -----------------------------------------------------------------

const clampInt = (v: unknown, lo: number, hi: number, fallback: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, Math.round(v))) : fallback;

/** Control characters, stripped from names typed or loaded from a save. */
// eslint-disable-next-line no-control-regex
const CONTROL_CHARS = /[\u0000-\u001f]/g;
const cleanText = (v: unknown, max: number): string =>
  typeof v === 'string' ? v.replace(CONTROL_CHARS, '').trim().slice(0, max) : '';

export function sanitizeIdentity(raw: unknown): Identity {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    firstName: cleanText(r.firstName, 16) || 'Rookie',
    lastName: cleanText(r.lastName, 18),
    nickname: cleanText(r.nickname, 18),
    nationality: typeof r.nationality === 'string' && /^[A-Z]{2}$/.test(r.nationality) ? r.nationality : 'GB',
    age: clampInt(r.age, MIN_AGE, MAX_AGE, 18),
  };
}

function stringList(raw: unknown, allowed?: (s: string) => boolean): string[] {
  if (!Array.isArray(raw)) return [];
  const out = raw.filter((s): s is string => typeof s === 'string' && (!allowed || allowed(s)));
  return [...new Set(out)];
}

function sanitizeRecord(raw: unknown): CareerRecord {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const n = (k: keyof CareerRecord) => clampInt(r[k], 0, 1e7, 0);
  return {
    matches: n('matches'),
    wins: n('wins'),
    losses: n('losses'),
    setsWon: n('setsWon'),
    setsLost: n('setsLost'),
    gamesWon: n('gamesWon'),
    gamesLost: n('gamesLost'),
    aces: n('aces'),
    doubleFaults: n('doubleFaults'),
    perfectShots: n('perfectShots'),
    winners: n('winners'),
    streak: n('streak'),
    bestStreak: n('bestStreak'),
    beaten: stringList(r.beaten, (id) => !!rosterPlayer(id)),
    tournamentsWon: n('tournamentsWon'),
    internationalTitles: n('internationalTitles'),
  };
}

function sanitizeHistory(raw: unknown): MatchLog[] {
  if (!Array.isArray(raw)) return [];
  const out: MatchLog[] = [];
  for (const h of raw.slice(-40)) {
    if (!h || typeof h !== 'object') continue;
    const r = h as Record<string, unknown>;
    if (typeof r.opponentId !== 'string') continue;
    const sets = Array.isArray(r.sets)
      ? r.sets
          .filter((s): s is [number, number] => Array.isArray(s) && s.length === 2 && s.every((g) => typeof g === 'number'))
          .slice(0, 5)
      : [];
    out.push({
      date: typeof r.date === 'string' ? r.date : new Date(0).toISOString(),
      opponentId: r.opponentId,
      won: r.won === true,
      sets,
      surface: r.surface === 'clay' || r.surface === 'grass' ? r.surface : 'hard',
      xp: clampInt(r.xp, 0, 1e6, 0),
      money: clampInt(r.money, 0, 1e7, 0),
    });
  }
  return out;
}

function numberMap(raw: unknown, lo: number, hi: number): Record<string, number> {
  const out: Record<string, number> = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>).slice(0, 300)) {
    if (typeof v === 'number' && Number.isFinite(v)) out[k.slice(0, 40)] = Math.max(lo, Math.min(hi, v));
  }
  return out;
}

export function sanitizeStory(raw: unknown): StoryState {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const completed = stringList(r.completedMissions).slice(0, 500);
  const a = r.active && typeof r.active === 'object' ? (r.active as Record<string, unknown>) : null;
  const chapter = clampInt(r.chapter, 1, 7, 1);
  return {
    chapter,
    chapterSeen: clampInt(r.chapterSeen, 0, chapter, 0),
    completedMissions: completed,
    failedMissions: stringList(r.failedMissions, (id) => completed.includes(id)),
    flags: numberMap(r.flags, -1e6, 1e6),
    bonds: numberMap(r.bonds, 0, 10),
    seenScenes: stringList(r.seenScenes).slice(0, 500),
    active:
      a && typeof a.missionId === 'string'
        ? { missionId: a.missionId.slice(0, 60), round: clampInt(a.round, 0, 9, 0) }
        : null,
  };
}

export function sanitizeWorld(raw: unknown): WorldState {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const day = clampInt(r.day, 1, 1e6, 1);
  const training: WorldState['training'] = {};
  const t = numberMap(r.training, 0, 100);
  for (const key of ATTRIBUTE_KEYS) if (t[key] !== undefined) training[key] = t[key];
  /** Dated entries, each id once. */
  const dated = (list: unknown) => {
    const seen = new Set<string>();
    return (Array.isArray(list) ? list.slice(0, 500) : []).flatMap((e: unknown) => {
      if (!e || typeof e !== 'object') return [];
      const x = e as Record<string, unknown>;
      if (typeof x.id !== 'string' || seen.has(x.id)) return [];
      seen.add(x.id);
      return [{ raw: x, id: x.id.slice(0, 60), day: clampInt(x.day, 1, day, 1) }];
    });
  };
  return {
    day,
    energy: clampInt(r.energy, 0, 100, 100),
    city: (VENUES as readonly unknown[]).includes(r.city) ? (r.city as Venue) : 'beach',
    training,
    showdownDay: clampInt(r.showdownDay, 0, day, 0),
    inbox: dated(r.inbox).map((e) => ({
      id: e.id,
      day: e.day,
      read: e.raw.read === true,
      reply: typeof e.raw.reply === 'number' ? clampInt(e.raw.reply, 0, 9, 0) : null,
    })),
    feed: dated(r.feed).map(({ id, day: d }) => ({ id, day: d })),
  };
}

export function sanitizeTour(raw: unknown): TourState {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const objects = (list: unknown, max: number) =>
    (Array.isArray(list) ? list.slice(-max) : []).filter((x): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x));
  const a = objects([r.active], 1)[0];
  const draw = a ? stringList(a.draw, (id) => id === 'you' || !!rosterPlayer(id)) : [];
  // A draw is only playable whole: you first, and four or eight players.
  const playable = a && typeof a.eventId === 'string' && draw[0] === 'you' && (draw.length === 4 || draw.length === 8);
  return {
    points: numberMap(r.points, 0.1, 1e6),
    mine: typeof r.mine === 'number' && Number.isFinite(r.mine) ? Math.max(0, Math.min(1e6, r.mine)) : 0,
    lastRanks: numberMap(r.lastRanks, 1, 1e5),
    credited: stringList(r.credited).slice(0, 100),
    active: playable
      ? { eventId: a.eventId as string, week: clampInt(a.week, 1, 1e6, 1), draw, round: clampInt(a.round, 0, Math.log2(draw.length) - 1, 0) }
      : null,
    entered: stringList(r.entered).slice(-60),
    history: objects(r.history, 60).flatMap((h) =>
      typeof h.eventId === 'string' && typeof h.result === 'string'
        ? [{
            eventId: h.eventId,
            week: clampInt(h.week, 1, 1e6, 1),
            result: h.result.slice(0, 30),
            champion: typeof h.champion === 'string' ? h.champion.slice(0, 40) : '',
            points: typeof h.points === 'number' && Number.isFinite(h.points) ? h.points : 0,
            money: clampInt(h.money, 0, 1e7, 0),
          }]
        : [],
    ),
    contracts: objects(r.contracts, 2).flatMap((c) =>
      typeof c.id === 'string' ? [{ id: c.id, week: clampInt(c.week, 1, 1e6, 1), from: clampInt(c.from, 0, 1e7, 0) }] : [],
    ),
    fees: stringList(r.fees).slice(0, 100),
  };
}

/**
 * Accept a career from storage. Returns null only when there is nothing
 * recognisable at all; anything else is repaired field by field.
 */
export function sanitizeCareer(raw: unknown): Career | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.id !== 'string' || !r.identity || typeof r.identity !== 'object') return null;
  const playstyle = (PLAYSTYLES as readonly unknown[]).includes(r.playstyle) ? (r.playstyle as Playstyle) : 'all-court';
  const attributes = sanitizeAttributes(r.attributes);
  for (const key of ATTRIBUTE_KEYS) attributes[key] = Math.min(ATTRIBUTE_CAP, attributes[key]);
  const owned = stringList(r.ownedItems, (id) => !!item(id));
  for (const id of STARTER_ITEMS) if (!owned.includes(id)) owned.push(id);
  const equipped = typeof r.equippedRacket === 'string' && owned.includes(r.equippedRacket) ? r.equippedRacket : 'racket-club';
  const level = clampInt(r.level, 1, MAX_LEVEL, 1);
  const career: Career = {
    version: CAREER_VERSION,
    id: r.id.slice(0, 40),
    createdAt: typeof r.createdAt === 'string' ? r.createdAt : new Date().toISOString(),
    updatedAt: typeof r.updatedAt === 'string' ? r.updatedAt : new Date().toISOString(),
    identity: sanitizeIdentity(r.identity),
    playstyle,
    color: typeof r.color === 'string' && /^#[0-9a-f]{6}$/i.test(r.color) ? r.color : SHIRT_COLORS[0],
    avatar: { ...sanitizeAvatar(r.avatar ?? DEFAULT_AVATAR), character: 'custom' },
    attributes,
    level,
    xp: clampInt(r.xp, 0, xpToNext(level) - 1, 0),
    devPoints: clampInt(r.devPoints, 0, 999, 0),
    money: clampInt(r.money, 0, 1e9, 0),
    record: sanitizeRecord(r.record),
    unlockedPlayers: stringList(r.unlockedPlayers, (id) => !!rosterPlayer(id)),
    newPlayers: stringList(r.newPlayers, (id) => !!rosterPlayer(id)),
    ownedItems: owned,
    equippedRacket: equipped,
    achievements: stringList(r.achievements, (id) => ACHIEVEMENTS.some((a) => a.id === id)),
    history: sanitizeHistory(r.history),
    story: sanitizeStory(r.story),
    world: sanitizeWorld(r.world),
    tour: sanitizeTour(r.tour),
  };
  // The racket shown is always the racket equipped.
  career.avatar.racketModel = item(equipped)?.racketModel ?? 'club';
  // Anything earned but not yet granted (e.g. after a rules change) is granted now.
  return applyUnlocks(career).career;
}

// --- Levels and attributes ---------------------------------------------------------

/** XP needed to go from `level` to the next one. */
export function xpToNext(level: number): number {
  return 100 + 60 * (level - 1);
}

/** Development points to raise an attribute from its current value by one. */
export function upgradeCost(value: number): number {
  return value < 60 ? 1 : value < 75 ? 2 : value < 90 ? 3 : 4;
}

export function canUpgrade(career: Career, key: AttributeKey): boolean {
  const value = career.attributes[key];
  return value < ATTRIBUTE_CAP && career.devPoints >= upgradeCost(value);
}

export function upgradeAttribute(career: Career, key: AttributeKey): Career {
  if (!canUpgrade(career, key)) return career;
  const cost = upgradeCost(career.attributes[key]);
  return {
    ...career,
    devPoints: career.devPoints - cost,
    attributes: { ...career.attributes, [key]: career.attributes[key] + 1 },
  };
}

/** Add XP, levelling up as many times as it pays for. */
export function addXp(career: Career, amount: number): { career: Career; levelsGained: number } {
  let { level, xp, devPoints } = career;
  let levelsGained = 0;
  xp += Math.max(0, Math.round(amount));
  while (level < MAX_LEVEL && xp >= xpToNext(level)) {
    xp -= xpToNext(level);
    level += 1;
    devPoints += POINTS_PER_LEVEL;
    levelsGained += 1;
  }
  if (level >= MAX_LEVEL) xp = 0;
  return { career: { ...career, level, xp, devPoints }, levelsGained };
}

/** Attributes as played: base plus the equipped racket's bonus. */
export function effectiveAttributes(career: Career): Attributes {
  const bonus = item(career.equippedRacket)?.bonus ?? {};
  const out = { ...career.attributes };
  for (const key of ATTRIBUTE_KEYS) {
    out[key] = Math.max(1, Math.min(ATTRIBUTE_CAP, out[key] + (bonus[key] ?? 0)));
  }
  return out;
}

export function displayName(career: Career): string {
  const { firstName, lastName } = career.identity;
  return lastName ? `${firstName} ${lastName}` : firstName;
}

// --- Achievements ---------------------------------------------------------------------

export type Achievement = { id: string; label: string; blurb: string; unlock: Requirement };

export const ACHIEVEMENTS: Achievement[] = [
  { id: 'first-win', label: 'First Blood', blurb: 'Win your first career match.', unlock: { kind: 'wins', n: 1 } },
  { id: 'wins-10', label: 'Getting Noticed', blurb: 'Win 10 career matches.', unlock: { kind: 'wins', n: 10 } },
  { id: 'wins-50', label: 'Tour Regular', blurb: 'Win 50 career matches.', unlock: { kind: 'wins', n: 50 } },
  { id: 'level-5', label: 'Level Up', blurb: 'Reach level 5.', unlock: { kind: 'level', n: 5 } },
  { id: 'level-20', label: 'Seasoned', blurb: 'Reach level 20.', unlock: { kind: 'level', n: 20 } },
  { id: 'perfect-50', label: 'Sweet Spot', blurb: 'Hit 50 perfect shots.', unlock: { kind: 'perfect', n: 50 } },
  { id: 'aces-25', label: 'Ace Machine', blurb: 'Serve 25 aces.', unlock: { kind: 'aces', n: 25 } },
  { id: 'streak-3', label: 'Hot Streak', blurb: 'Win 3 career matches in a row.', unlock: { kind: 'streak', n: 3 } },
  { id: 'streak-10', label: 'Unstoppable', blurb: 'Win 10 career matches in a row.', unlock: { kind: 'streak', n: 10 } },
  { id: 'first-title', label: 'Champion', blurb: 'Win your first tournament.', unlock: { kind: 'tournaments', n: 1 } },
];

// --- Unlocks --------------------------------------------------------------------------

export type Unlock =
  | { kind: 'player'; id: string }
  | { kind: 'item'; id: string }
  | { kind: 'achievement'; id: string };

export function progressOf(career: Career): Progress {
  return { level: career.level, record: career.record, chapter: career.story.chapter };
}

/** Grant everything the career has earned and not yet received. */
export function applyUnlocks(career: Career): { career: Career; unlocks: Unlock[] } {
  const progress = progressOf(career);
  const unlocks: Unlock[] = [];
  const players = [...career.unlockedPlayers];
  const fresh = [...career.newPlayers];
  for (const p of ROSTER_PLAYERS) {
    if (!players.includes(p.id) && isMet(p.unlock, progress)) {
      players.push(p.id);
      // The starting line-up is not "new"; everything earned later is.
      if (p.unlock.kind !== 'start') {
        fresh.push(p.id);
        unlocks.push({ kind: 'player', id: p.id });
      }
    }
  }
  const owned = [...career.ownedItems];
  for (const it of ITEMS) {
    if (it.unlock && !owned.includes(it.id) && isMet(it.unlock, progress)) {
      owned.push(it.id);
      unlocks.push({ kind: 'item', id: it.id });
    }
  }
  const achievements = [...career.achievements];
  for (const a of ACHIEVEMENTS) {
    if (!achievements.includes(a.id) && isMet(a.unlock, progress)) {
      achievements.push(a.id);
      unlocks.push({ kind: 'achievement', id: a.id });
    }
  }
  return {
    career: { ...career, unlockedPlayers: players, newPlayers: fresh, ownedItems: owned, achievements },
    unlocks,
  };
}

// --- Match results -------------------------------------------------------------------

/** What the career needs to know about a finished match, from the player's side. */
export type MatchResult = {
  opponentId: string;
  won: boolean;
  /** Set scores from the player's side. */
  sets: [number, number][];
  surface: Surface;
  aces: number;
  doubleFaults: number;
  perfectShots: number;
  winners: number;
};

export type Rewards = {
  xp: number;
  money: number;
  levelsGained: number;
  devPointsGained: number;
  unlocks: Unlock[];
  /** Level and XP before and after, for the animated bar. */
  before: { level: number; xp: number };
  after: { level: number; xp: number };
};

const TIER_REWARD: Record<Tier, number> = { rookie: 1, amateur: 1.25, rising: 1.55, pro: 1.9, elite: 2.3, legend: 2.8 };

/** XP and prize money for a match, before it is applied. */
export function matchRewards(result: MatchResult): { xp: number; money: number } {
  const opponent = rosterPlayer(result.opponentId);
  const mult = opponent ? TIER_REWARD[opponent.tier] : 1;
  const gamesWon = result.sets.reduce((s, [g]) => s + g, 0);
  const xp =
    (30 + (result.won ? 55 : 0) + 6 * gamesWon + 2 * result.perfectShots + 3 * result.aces + result.winners) * mult;
  const money = (result.won ? 60 : 15) * mult + 5 * gamesWon;
  return { xp: Math.round(xp), money: Math.round(money) };
}

/** Record a finished match: stats, XP, money, unlocks. */
export function applyMatchResult(career: Career, result: MatchResult, now = new Date()): { career: Career; rewards: Rewards } {
  const { xp, money } = matchRewards(result);
  const r = career.record;
  const setsWon = result.sets.filter(([a, b]) => a > b).length;
  const streak = result.won ? r.streak + 1 : 0;
  const record: CareerRecord = {
    ...r,
    matches: r.matches + 1,
    wins: r.wins + (result.won ? 1 : 0),
    losses: r.losses + (result.won ? 0 : 1),
    setsWon: r.setsWon + setsWon,
    setsLost: r.setsLost + (result.sets.length - setsWon),
    gamesWon: r.gamesWon + result.sets.reduce((s, [a]) => s + a, 0),
    gamesLost: r.gamesLost + result.sets.reduce((s, [, b]) => s + b, 0),
    aces: r.aces + result.aces,
    doubleFaults: r.doubleFaults + result.doubleFaults,
    perfectShots: r.perfectShots + result.perfectShots,
    winners: r.winners + result.winners,
    streak,
    bestStreak: Math.max(r.bestStreak, streak),
    beaten: result.won && !r.beaten.includes(result.opponentId) ? [...r.beaten, result.opponentId] : r.beaten,
  };
  const before = { level: career.level, xp: career.xp };
  const log: MatchLog = {
    date: now.toISOString(),
    opponentId: result.opponentId,
    won: result.won,
    sets: result.sets,
    surface: result.surface,
    xp,
    money,
  };
  let next: Career = {
    ...career,
    record,
    money: career.money + money,
    history: [...career.history, log].slice(-40),
    updatedAt: now.toISOString(),
  };
  const levelled = addXp(next, xp);
  next = levelled.career;
  const unlocked = applyUnlocks(next);
  next = unlocked.career;
  return {
    career: next,
    rewards: {
      xp,
      money,
      levelsGained: levelled.levelsGained,
      devPointsGained: levelled.levelsGained * POINTS_PER_LEVEL,
      unlocks: unlocked.unlocks,
      before,
      after: { level: next.level, xp: next.xp },
    },
  };
}

// --- Choosing opponents ------------------------------------------------------------------

/** The player's rough strength on the same scale as roster players. */
export function careerOverall(career: Career): number {
  const a = effectiveAttributes(career);
  return Math.round(ATTRIBUTE_KEYS.reduce((s, k) => s + a[k], 0) / ATTRIBUTE_KEYS.length);
}

/**
 * Three opponents for the next career match: one easier, one about even and
 * one harder than the player, so there is always a safe match and a stretch.
 */
export function suggestOpponents(career: Career): string[] {
  const me = careerOverall(career);
  const scored = ROSTER_PLAYERS.map((p) => ({
    id: p.id,
    gap: Math.round(Object.values(p.attributes).reduce((s, v) => s + v, 0) / 10) - me,
    order: TIER_INFO[p.tier].order,
  }));
  const pick = (lo: number, hi: number, taken: string[]) =>
    scored
      .filter((s) => s.gap >= lo && s.gap <= hi && !taken.includes(s.id))
      .sort((a, b) => Math.abs(a.gap - (lo + hi) / 2) - Math.abs(b.gap - (lo + hi) / 2))[0]?.id;
  const out: string[] = [];
  for (const [lo, hi] of [[-14, -3], [-3, 4], [4, 14]] as const) {
    const id = pick(lo, hi, out) ?? pick(-40, 40, out);
    if (id) out.push(id);
  }
  return out;
}

// --- Shop and equipment -------------------------------------------------------------------

export type ShopResult = { ok: true; career: Career } | { ok: false; reason: 'owned' | 'not-for-sale' | 'funds' | 'unknown' };

export function buyItem(career: Career, id: string): ShopResult {
  const it = item(id);
  if (!it) return { ok: false, reason: 'unknown' };
  if (career.ownedItems.includes(id)) return { ok: false, reason: 'owned' };
  if (it.price <= 0) return { ok: false, reason: 'not-for-sale' };
  if (career.money < it.price) return { ok: false, reason: 'funds' };
  return { ok: true, career: { ...career, money: career.money - it.price, ownedItems: [...career.ownedItems, id] } };
}

export function equipRacket(career: Career, id: string): Career {
  const it = item(id);
  if (!it || it.kind !== 'racket' || !career.ownedItems.includes(id)) return career;
  return { ...career, equippedRacket: id, avatar: { ...career.avatar, racketModel: it.racketModel ?? 'club' } };
}

/** Put on an owned outfit: it overwrites the clothing parts of the look. */
export function wearOutfit(career: Career, id: string): Career {
  const it = item(id);
  if (!it || it.kind !== 'outfit' || !it.outfit || !career.ownedItems.includes(id)) return career;
  const { color, ...look } = it.outfit;
  return {
    ...career,
    color: color ?? career.color,
    avatar: sanitizeAvatar({ ...career.avatar, ...look, character: 'custom', racketModel: career.avatar.racketModel }),
  };
}

/** Mark the collection as seen. */
export function clearNewPlayers(career: Career): Career {
  return career.newPlayers.length ? { ...career, newPlayers: [] } : career;
}
