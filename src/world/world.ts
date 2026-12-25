/**
 * Life between matches: days, energy, training, travel, and what arrives on
 * the phone. Pure functions over the career, like the rest of its rules; the
 * save shape (WorldState) is in career/career.ts.
 *
 * Energy is deliberately gentle. Matches and training use it, sleeping gives
 * it back, and being tired only makes training less effective: it never stops
 * you from playing.
 */

import { ATTRIBUTE_CAP, applyUnlocks, careerOverall, upgradeCost } from '../career/career';
import type { Career, MatchResult, Rewards, WorldState } from '../career/career';
import { ROSTER_PLAYERS, overall, rosterPlayer } from '../career/roster';
import type { AttributeKey } from '../game/rules';
import { VENUES } from '../game/venues';
import type { Venue } from '../game/venues';
import { SCENES } from '../story/scenes';
import { applyEffects, checkAll, storyView } from '../story/story';
import { MESSAGES, POSTS } from './phone';
import type { Message } from './phone';

export const MAX_ENERGY = 100;
export const MATCH_ENERGY = 25;
export const TRAINING_ENERGY = 25;
/** How much of its value training keeps when you are too tired for it. */
export const TIRED_FACTOR = 0.4;

const withWorld = (career: Career, world: Partial<WorldState>): Career => ({ ...career, world: { ...career.world, ...world } });

// --- Days ---------------------------------------------------------------------------------

export const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;
/** Day 1 is a Monday. */
export const weekday = (day: number) => WEEKDAYS[(day - 1) % 7];
export const weekOf = (day: number) => Math.ceil(day / 7);

/** Sleep: a new day with full energy. */
export function rest(career: Career): Career {
  return withWorld(career, { day: career.world.day + 1, energy: MAX_ENERGY });
}

export function spendEnergy(career: Career, amount: number): Career {
  return withWorld(career, { energy: Math.max(0, career.world.energy - amount) });
}

// --- Travel ----------------------------------------------------------------------------------

/** The story chapter that opens each city. */
export const CITY_CHAPTER: Record<Venue, number> = { beach: 1, paris: 4, sydney: 5 };

export const cityOpen = (career: Career, city: Venue) => career.story.chapter >= CITY_CHAPTER[city];

/** Flying takes a day; you arrive rested. */
export function travel(career: Career, city: Venue): Career {
  if (city === career.world.city || !VENUES.includes(city) || !cityOpen(career, city)) return career;
  return withWorld(rest(career), { city });
}

// --- Sunday Showdown ----------------------------------------------------------------------------

/** One special match a week, at the stadium, for double prize money. */
export const isShowdownDay = (day: number) => day % 7 === 0;
export const showdownOpen = (career: Career) => isShowdownDay(career.world.day) && career.world.showdownDay !== career.world.day;

/** A slightly stronger opponent, different each week, the same all day. */
export function showdownOpponent(career: Career, day = career.world.day): string {
  const me = careerOverall(career);
  const near = ROSTER_PLAYERS.map((p) => ({ id: p.id, off: Math.abs(overall(p.attributes) - me - 4) }))
    .sort((a, b) => a.off - b.off || a.id.localeCompare(b.id))
    .slice(0, 4);
  return near[weekOf(day) % near.length].id;
}

/** After a free match: energy used and, for the showdown, the prize paid twice. */
export function afterFreeMatch(career: Career, result: MatchResult, rewards: Rewards, showdown: boolean): { career: Career; rewards: Rewards } {
  const tired = spendEnergy(career, MATCH_ENERGY);
  if (!showdown || !showdownOpen(career)) return { career: tired, rewards };
  const history = tired.history.map((h, i) => (i === tired.history.length - 1 && h.opponentId === result.opponentId ? { ...h, money: h.money * 2 } : h));
  return {
    career: withWorld({ ...tired, history, money: tired.money + rewards.money }, { showdownDay: tired.world.day }),
    rewards: { ...rewards, money: rewards.money * 2 },
  };
}

// --- Training --------------------------------------------------------------------------------------

export type Drill = { id: string; label: string; blurb: string; trains: [AttributeKey, AttributeKey]; speed: number };

/** Each drill trains one attribute fully and a second one by half. */
export const DRILLS: Drill[] = [
  { id: 'serve', label: 'Serve basket', blurb: 'Fifty balls, one target.', trains: ['serve', 'power'], speed: 1.15 },
  { id: 'forehand', label: 'Forehand lanes', blurb: 'Deep, heavy and between the cones.', trains: ['forehand', 'accuracy'], speed: 1 },
  { id: 'backhand', label: 'Backhand wall', blurb: 'The wall never misses.', trains: ['backhand', 'consistency'], speed: 1 },
  { id: 'net', label: 'Net reactions', blurb: 'Quick hands at close range.', trains: ['volley', 'reflexes'], speed: 1.4 },
  { id: 'sprints', label: 'Line sprints', blurb: 'Everybody’s least favourite.', trains: ['speed', 'stamina'], speed: 1.25 },
  { id: 'rally', label: 'Hundred-ball rally', blurb: 'Boring, until it wins you a match.', trains: ['consistency', 'stamina'], speed: 0.85 },
  { id: 'targets', label: 'Target practice', blurb: 'Hit the can. Hit it again.', trains: ['accuracy', 'forehand'], speed: 1.1 },
  { id: 'returns', label: 'Return reflexes', blurb: 'Big serves, coming at you.', trains: ['reflexes', 'backhand'], speed: 1.5 },
  { id: 'gym', label: 'Gym session', blurb: 'Medicine balls and loud music.', trains: ['power', 'speed'], speed: 0.95 },
  { id: 'run', label: 'Beach run', blurb: 'Five kilometres of thinking.', trains: ['stamina', 'reflexes'], speed: 0.8 },
];

export type TrainingGain = { key: AttributeKey; from: number; progress: number; raised: number };

/**
 * Finish a drill. `quality` is 0-1, from the timing game. Progress fills a
 * bar per attribute; a full bar raises it by one. Higher attributes need more.
 */
export function train(career: Career, drillId: string, quality: number): { career: Career; gains: TrainingGain[]; tired: boolean } {
  const drill = DRILLS.find((d) => d.id === drillId);
  if (!drill) return { career, gains: [], tired: false };
  const tired = career.world.energy < TRAINING_ENERGY;
  const q = Number.isFinite(quality) ? Math.max(0, Math.min(1, quality)) : 0;
  const base = (16 + 28 * q) * (tired ? TIRED_FACTOR : 1);
  const attributes = { ...career.attributes };
  const training = { ...career.world.training };
  const gains = drill.trains.map((key, i): TrainingGain => {
    const from = attributes[key];
    if (from >= ATTRIBUTE_CAP) return { key, from, progress: 0, raised: 0 };
    let progress = (training[key] ?? 0) + (base * (i === 0 ? 1 : 0.5)) / upgradeCost(from);
    let raised = 0;
    if (progress >= 100) {
      progress -= 100;
      raised = 1;
      attributes[key] = from + 1;
    }
    training[key] = Math.round(progress * 10) / 10;
    return { key, from, progress: training[key], raised };
  });
  const next = spendEnergy(withWorld({ ...career, attributes }, { training }), TRAINING_ENERGY);
  return { career: applyUnlocks(next).career, gains, tired };
}

// --- People --------------------------------------------------------------------------------------------

/** Has this character appeared in a scene you have watched? */
export const hasMet = (career: Career, id: string): boolean =>
  SCENES.some(
    (s) => career.story.seenScenes.includes(s.id) && s.cast.some((c) => (typeof c === 'string' ? c : c.id) === id),
  );

// --- The phone --------------------------------------------------------------------------------------------

/** Deliver every message and post whose moment has come. Same career back if nothing is new. */
export function deliver(career: Career): Career {
  const view = storyView(career);
  const { inbox, feed, day } = career.world;
  const fresh = (list: { id: string; when: Message['when'] }[], have: { id: string }[]) =>
    list.filter((m) => !have.some((h) => h.id === m.id) && checkAll(m.when, view)).map((m) => ({ id: m.id, day }));
  const messages = fresh(MESSAGES, inbox).map((m) => ({ ...m, read: false, reply: null }));
  const posts = fresh(POSTS, feed);
  if (!messages.length && !posts.length) return career;
  return withWorld(career, { inbox: [...inbox, ...messages], feed: [...feed, ...posts] });
}

export const messageById = (id: string) => MESSAGES.find((m) => m.id === id);
export const unreadCount = (career: Career) => career.world.inbox.filter((m) => !m.read).length;

export function readThread(career: Career, from: string): Career {
  const { inbox } = career.world;
  const mine = (id: string) => messageById(id)?.from === from;
  if (!inbox.some((m) => !m.read && mine(m.id))) return career;
  return withWorld(career, { inbox: inbox.map((m) => (mine(m.id) ? { ...m, read: true } : m)) });
}

/** Answer a message, once. */
export function reply(career: Career, id: string, choice: number): Career {
  const chosen = messageById(id)?.replies?.[choice];
  const got = career.world.inbox.find((m) => m.id === id);
  if (!chosen || !got || got.reply !== null) return career;
  const next = chosen.effects ? applyEffects(career, [chosen.effects]) : career;
  return withWorld(next, { inbox: career.world.inbox.map((m) => (m.id === id ? { ...m, read: true, reply: choice } : m)) });
}

// --- Rankings ----------------------------------------------------------------------------------------------

/** World rankings of the active players. Duval and Cruz are legends, off the list. */
const RANKS: Record<string, number> = {
  'zara-quinn': 1, 'celeste-moreau': 2, 'nikolai-varga': 3, 'hiro-nakamura': 4, 'viktor-holm': 6, 'lucas-ferreira': 9,
  'amara-diallo': 12, 'ingrid-halvorsen': 16, 'aria-castellane': 21, 'mateo-silva': 31, 'hana-seo': 38, 'ezra-vale': 45,
  'rafiq-haddad': 120, 'elin-sundqvist': 140, 'diego-fuentes': 165, 'jun-takeda': 190, 'sofia-marchetti': 230,
  'leo-brandt': 610, 'pippa-lowe': 680, 'nia-okafor': 740, 'kai-moana': 800, 'tomas-reyes': 905,
};

/** Where each big event leaves you: [mission, if won, if lost]. Matches what the story says. */
const MILESTONES: [string, number, number][] = [
  ['c1-cup', 760, 980], ['c2-regional', 330, 520], ['c3-open', 130, 210], ['c4-qualifier', 95, 150],
  ['c4-lumiere', 24, 48], ['c5-harbour', 10, 15],
];

/** Your world ranking, or null before your first win. */
export function worldRank(career: Career): number | null {
  if ((career.story.flags.number1 ?? 0) >= 1) return 1;
  const { completedMissions: done, failedMissions: failed } = career.story;
  if (career.record.wins === 0) return null;
  let base = 1200;
  for (const [id, won, lost] of MILESTONES) if (done.includes(id)) base = Math.min(base, failed.includes(id) ? lost : won);
  if (done.includes('c6-crown') && !failed.includes('c6-crown')) base = 2;
  // Every win helps a little, but only big events move you far.
  return Math.max(2, Math.round(base * Math.max(0.7, 0.985 ** career.record.wins)));
}

export type RankRow = { id: string; name: string; rank: number; you: boolean };

export function rankings(career: Career): RankRow[] {
  const mine = worldRank(career);
  const rows: RankRow[] = Object.entries(RANKS).map(([id, r]) => {
    const p = rosterPlayer(id);
    return { id, name: p ? `${p.firstName} ${p.lastName}` : id, rank: mine !== null && r >= mine ? r + 1 : r, you: false };
  });
  if (mine !== null) rows.push({ id: 'you', name: career.identity.nickname || career.identity.firstName, rank: mine, you: true });
  return rows.sort((a, b) => a.rank - b.rank);
}
