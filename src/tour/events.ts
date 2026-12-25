/** The season: which tournaments are played in which week. An eight-week cycle, forever. */

import type { Venue } from '../game/venues';

export type EventLevel = 'challenger' | 'tour' | 'masters' | 'major';

export type TourEvent = {
  id: string;
  name: string;
  city: Venue;
  level: EventLevel;
};

export type LevelInfo = {
  label: string;
  /** Ranking points and prize money for the champion. */
  points: number;
  money: number;
  xp: number;
  /** Players in the draw: 4 or 8. */
  draw: 4 | 8;
  /** You must be ranked this high (this number or lower) to enter; null for everybody. */
  entryRank: number | null;
  /** Overall strength of the field. */
  field: [number, number];
};

export const LEVELS: Record<EventLevel, LevelInfo> = {
  challenger: { label: 'Challenger', points: 40, money: 300, xp: 90, draw: 4, entryRank: null, field: [36, 50] },
  tour: { label: 'Tour', points: 240, money: 900, xp: 200, draw: 8, entryRank: 400, field: [44, 67] },
  masters: { label: 'Masters', points: 800, money: 2200, xp: 350, draw: 8, entryRank: 120, field: [55, 78] },
  major: { label: 'Major', points: 2000, money: 6000, xp: 600, draw: 8, entryRank: 50, field: [62, 80] },
};

/** Share of the champion's points, and of the money and XP, by how many wins short of the title you were. */
export const POINT_SHARE = [1, 0.55, 0.25, 0.02];
export const MONEY_SHARE = [1, 0.5, 0.25, 0.08];

const CHALLENGERS: TourEvent[] = [
  { id: 'solano-challenger', name: 'Solano Challenger', city: 'beach', level: 'challenger' },
  { id: 'lighthouse-cup', name: 'Lighthouse Cup', city: 'beach', level: 'challenger' },
  { id: 'clay-coast', name: 'Clay Coast Challenger', city: 'beach', level: 'challenger' },
  { id: 'palm-court', name: 'Palm Court Classic', city: 'beach', level: 'challenger' },
];

const MAIN: TourEvent[] = [
  { id: 'sunset-open', name: 'Sunset Open', city: 'beach', level: 'tour' },
  { id: 'riverside-grass', name: 'Riverside Grass Open', city: 'paris', level: 'tour' },
  { id: 'quayside-open', name: 'Quayside Open', city: 'sydney', level: 'tour' },
  { id: 'coastal-masters', name: 'Coastal Masters', city: 'beach', level: 'masters' },
  { id: 'garden-masters', name: 'Garden Masters', city: 'paris', level: 'masters' },
  { id: 'dune-open', name: 'Dune Open', city: 'beach', level: 'tour' },
  { id: 'southern-masters', name: 'Southern Masters', city: 'sydney', level: 'masters' },
  { id: 'world-classic', name: 'World Tennis Classic', city: 'paris', level: 'major' },
];

export const EVENTS = [...CHALLENGERS, ...MAIN];
export const eventById = (id: string) => EVENTS.find((e) => e.id === id);

/** Every week: a challenger in Port Solano, and one bigger tournament. */
export const eventsInWeek = (week: number): TourEvent[] => [
  CHALLENGERS[(week - 1) % CHALLENGERS.length],
  MAIN[(week - 1) % MAIN.length],
];

/** You can enter from Wednesday to Saturday. Once in, your rounds wait for you. */
export const ENTRY_DAYS = [3, 4, 5, 6];
