/**
 * Unlock requirements: something the player has actually done in their
 * career. Shared by players, items and achievements, so one function decides
 * them all and one function describes them all.
 */

import type { CareerRecord } from './career';

export type Requirement =
  | { kind: 'start' }
  | { kind: 'wins'; n: number }
  | { kind: 'level'; n: number }
  | { kind: 'perfect'; n: number }
  | { kind: 'aces'; n: number }
  | { kind: 'streak'; n: number }
  | { kind: 'beat'; id: string }
  | { kind: 'tournaments'; n: number }
  | { kind: 'international' }
  /** Reach this story chapter (7 = the story is complete). */
  | { kind: 'chapter'; n: number };

/** What a requirement is checked against. */
export type Progress = {
  level: number;
  record: CareerRecord;
  chapter: number;
};

export function isMet(req: Requirement, p: Progress): boolean {
  return progressToward(req, p).done;
}

/** How far along a requirement is, for progress bars: `have` of `need`. */
export function progressToward(req: Requirement, p: Progress): { have: number; need: number; done: boolean } {
  const r = p.record;
  const of = (have: number, need: number) => ({ have: Math.min(have, need), need, done: have >= need });
  switch (req.kind) {
    case 'start':
      return of(1, 1);
    case 'wins':
      return of(r.wins, req.n);
    case 'level':
      return of(p.level, req.n);
    case 'perfect':
      return of(r.perfectShots, req.n);
    case 'aces':
      return of(r.aces, req.n);
    case 'streak':
      return of(r.bestStreak, req.n);
    case 'beat':
      return of(r.beaten.includes(req.id) ? 1 : 0, 1);
    case 'tournaments':
      return of(r.tournamentsWon, req.n);
    case 'international':
      return of(r.internationalTitles, 1);
    case 'chapter':
      return of(p.chapter, req.n);
  }
}

/** A sentence for the locked card: "Win 10 career matches". */
export function describe(req: Requirement, names: (id: string) => string = (id) => id): string {
  switch (req.kind) {
    case 'start':
      return 'Available from the start';
    case 'wins':
      return req.n === 1 ? 'Win your first career match' : `Win ${req.n} career matches`;
    case 'level':
      return `Reach level ${req.n}`;
    case 'perfect':
      return `Hit ${req.n} perfect shots in career matches`;
    case 'aces':
      return `Serve ${req.n} aces in career matches`;
    case 'streak':
      return `Win ${req.n} career matches in a row`;
    case 'beat':
      return `Beat ${names(req.id)} in a career match`;
    case 'tournaments':
      return req.n === 1 ? 'Win your first tournament' : `Win ${req.n} tournaments`;
    case 'international':
      return 'Win an international championship';
    case 'chapter':
      return req.n >= 7 ? 'Complete the story' : `Reach story chapter ${req.n}`;
  }
}
