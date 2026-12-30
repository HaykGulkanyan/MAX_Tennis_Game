/**
 * Unfinished matches. A match against the computer is kept after every point,
 * so it can be left and picked up later, or survive a closed tab. One of each
 * kind is remembered: a quick match and a career match.
 *
 * What is kept is the simulation's own snapshot, taken between points, so a
 * resumed match goes on with the same score, serve, stamina and statistics.
 */

import { create } from 'zustand';

import type { Career } from '../career/career';
import type { KeyValueStorage } from '../career/save';
import type { MatchKind } from '../career/useCareer';
import { sanitizeProfile } from '../game/avatar';
import { sanitizeConfig } from '../game/rules';
import type { Difficulty, GameSnapshot, PlayerProfile } from '../game/types';
import { VENUES } from '../game/venues';
import type { Venue } from '../game/venues';

export type SavedKind = 'ai' | 'career';

export type SavedMatch = {
  version: 1;
  kind: SavedKind;
  savedAt: string;
  venue: Venue;
  difficulty: Difficulty;
  profiles: [PlayerProfile, PlayerProfile];
  /** Roster id of the computer's player, for its style of play. */
  opponentId: string | null;
  /** Career matches: which moment of which career this belongs to. */
  careerKey: string | null;
  matchKind: MatchKind;
  snapshot: GameSnapshot;
};

const KEYS: Record<SavedKind, string> = { ai: 'maxtennis.match.quick', career: 'maxtennis.match.career' };

/**
 * Names the moment a career match belongs to. Once another match has been
 * played, or a day has gone by, the career has moved on and it cannot resume.
 */
export function careerKey(c: Career): string {
  const story = c.story.active ? `${c.story.active.missionId}:${c.story.active.round}` : '';
  const tour = c.tour.active ? `${c.tour.active.eventId}:${c.tour.active.round}` : '';
  return [c.id, c.record.wins, c.record.losses, c.world.day, story, tour].join('|');
}

const pair = (v: unknown): v is [number, number] =>
  Array.isArray(v) && v.length === 2 && v.every((n) => typeof n === 'number' && Number.isFinite(n));

/** A saved file is checked like network data: anything odd and it is not offered. */
export function parseSavedMatch(text: string | null, kind: SavedKind): SavedMatch | null {
  if (!text) return null;
  try {
    const m = JSON.parse(text) as SavedMatch;
    const s = m.snapshot;
    if (m.version !== 1 || m.kind !== kind || !VENUES.includes(m.venue)) return null;
    if (!pair(s.match.scores) || !pair(s.match.games) || !pair(s.match.sets) || !Array.isArray(s.match.setScores)) return null;
    if (!s.match.setScores.every(pair) || s.match.phase === 'match-over' || s.match.winner !== null) return null;
    if (s.match.server !== 0 && s.match.server !== 1) return null;
    if (!pair([s.players[0].position.x, s.players[1].position.x]) || s.players.length !== 2 || s.stats.length !== 2) return null;
    if (!Number.isFinite(s.ball.position.x) || !Number.isFinite(s.rng) || !Number.isFinite(s.match.resetTimer)) return null;
    return {
      ...m,
      difficulty: ['easy', 'medium', 'hard'].includes(m.difficulty) ? m.difficulty : 'medium',
      profiles: [sanitizeProfile(m.profiles[0]), sanitizeProfile(m.profiles[1])],
      snapshot: { ...s, config: sanitizeConfig(s.config), paused: false, call: null, review: false, ackedSeq: [0, 0] },
    };
  } catch {
    return null;
  }
}

export function writeMatch(storage: KeyValueStorage, match: SavedMatch): boolean {
  try {
    storage.setItem(KEYS[match.kind], JSON.stringify(match));
    return true;
  } catch {
    return false;
  }
}

export function readMatch(storage: KeyValueStorage, kind: SavedKind): SavedMatch | null {
  try {
    return parseSavedMatch(storage.getItem(KEYS[kind]), kind);
  } catch {
    return null;
  }
}

type MatchSaves = {
  ai: SavedMatch | null;
  career: SavedMatch | null;
  /** False when the browser refused to keep it. */
  put: (match: SavedMatch) => boolean;
  drop: (kind: SavedKind) => void;
};

export const useMatchSaves = create<MatchSaves>((set) => ({
  ai: typeof window === 'undefined' ? null : readMatch(window.localStorage, 'ai'),
  career: typeof window === 'undefined' ? null : readMatch(window.localStorage, 'career'),
  put: (match) => {
    const ok = writeMatch(window.localStorage, match);
    if (ok) set({ [match.kind]: match });
    return ok;
  },
  drop: (kind) => {
    try {
      window.localStorage.removeItem(KEYS[kind]);
    } catch {
      // Blocked storage never held it in the first place.
    }
    set({ [kind]: null });
  },
}));
