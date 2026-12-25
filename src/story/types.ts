/**
 * The shapes of the story: scenes (lines of dialogue, with choices) and
 * missions (a scene, a match, or a small tournament, with rewards).
 */

import type { Venue } from '../game/venues';

/** A condition on the career, for lines, missions and rewards. */
export type Cond =
  /** A story flag (unset flags are 0). */
  | { flag: string; min?: number; max?: number }
  /** A bond with a story character. */
  | { bond: string; min?: number; max?: number }
  /** A mission finished successfully. */
  | { won: string }
  /** A mission finished, but not successfully. */
  | { lost: string }
  /** A mission finished either way. */
  | { done: string }
  /** A roster player beaten at least once, anywhere in the career. */
  | { beat: string }
  | { not: Cond }
  | { any: Cond[] };

/** A face for the line; the model's face presets. */
export type Mood = 'happy' | 'focused' | 'angry' | 'surprised';

/** What a choice (or a whole scene) changes. */
export type Effects = {
  /** Added to the bond, clamped 0-10. */
  bonds?: Record<string, number>;
  /** Set to this value. */
  flags?: Record<string, number>;
  money?: number;
};

export type Choice = {
  text: string;
  effects?: Effects;
  /** Lines played right after this choice. */
  reply?: Line[];
};

export type Line = {
  /** A story character id, a roster player id, 'you', or 'narrator'. */
  who: string;
  /** May use {first}, {last}, {name} and {nick}. */
  text: string;
  /** What is said aloud, where the text needs your name (recordings cannot say it). */
  spoken?: string;
  mood?: Mood;
  /** A gesture: 'cheer' plays the celebration. */
  act?: 'cheer';
  /** Played only when every condition holds. */
  if?: Cond[];
  /** A choice for you: the line's text is the prompt (often empty). */
  choices?: Choice[];
};

export const SETS = [
  'home',
  'store',
  'press',
  'office',
  'lounge',
  'court-solano',
  'court-paris',
  'court-sydney',
] as const;
export type SetId = (typeof SETS)[number];

/** Somebody on stage: an id, shown only if the conditions hold. */
export type CastMember = string | { id: string; if: Cond[] };

export type Scene = {
  id: string;
  title: string;
  set: SetId;
  night?: boolean;
  cast: CastMember[];
  lines: Line[];
};

/** Where a mission happens; the city map of Phase 4 groups them by this. */
export type Location = 'home' | 'academy' | 'center' | 'store' | 'stadium' | 'training';

export type Objective =
  | { kind: 'win' }
  /** Win at least n games over the match. */
  | { kind: 'games'; n: number }
  /** Win at least one set. */
  | { kind: 'set' }
  | { kind: 'aces'; n: number }
  | { kind: 'perfect'; n: number }
  | { kind: 'winners'; n: number };

export type Round = {
  opponent: string;
  /** "Semi-final", "Final"; empty for a single match. */
  label: string;
  /** Short set or best of three short sets (finals). Full length if set in Settings. */
  format: 'short' | 'short3';
  venue: Venue;
  /** Played before this round (the first round uses the mission's intro). */
  scene?: string;
};

export type Reward = {
  xp: number;
  money: number;
  /** Items granted, optionally only when a condition holds. */
  items?: (string | { id: string; if: Cond[] })[];
  bonds?: Record<string, number>;
  flags?: Record<string, number>;
};

export type Mission = {
  id: string;
  chapter: number;
  kind: 'main' | 'side';
  title: string;
  blurb: string;
  location: Location;
  /** Side missions: extra conditions before they appear. */
  requires?: Cond[];
  /** A scene-only mission plays this scene. */
  scene?: string;
  /** Before a match mission's first round. */
  intro?: string;
  /** A match mission: one round, or several (a tournament). */
  rounds?: Round[];
  /** What counts as success in a single match (default: win it). Tournaments: win every round. */
  objectives?: Objective[];
  tournament?: { name: string; level: 'local' | 'pro' | 'international' };
  outro?: { success?: string; failure?: string };
  /** Given on success. */
  reward: Reward;
  /** Given when a match mission fails (default: a third of the XP). */
  consolation?: Partial<Reward>;
};

export type Chapter = {
  n: number;
  title: string;
  tagline: string;
  /** The backdrop of the chapter card. */
  venue: Venue;
};
