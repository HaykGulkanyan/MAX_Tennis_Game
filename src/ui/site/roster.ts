/**
 * The players shown on the menu's Players page, and the menu's pictures.
 *
 * Each entry is keyed by the game's character id. A character only becomes
 * pickable once the game actually has it (it is listed in CHARACTERS); until
 * then the page shows it as coming soon, so the roster can be ahead of the
 * models without offering something that cannot be played.
 *
 * The names here are the menu's nicknames for each look; the in-game label
 * lives with the character in game/avatar.ts.
 */

import { CHARACTERS } from '../../game/avatar';
import type { Character } from '../../game/avatar';
import type { Venue } from '../../game/venues';

/** A file under public/site/, with the base path the build is served from. */
export function siteImage(path: string): string {
  return `${import.meta.env.BASE_URL}site/${path}`;
}

export type RosterEntry = {
  id: string;
  name: string;
  blurb: string;
  image: string;
};

export const ROSTER: readonly RosterEntry[] = [
  { id: 'max', name: 'Max', blurb: 'The original. Junior racket, big heart, never gives up on a ball.' },
  { id: 'federer', name: 'The Classic', blurb: 'All white, every time. Smooth from every part of the court.' },
  { id: 'nadal', name: 'The Grinder', blurb: 'Runs down every ball and never gives a point away.' },
  { id: 'novak', name: 'The Wall', blurb: 'Gets everything back. You will have to hit one more.' },
  { id: 'sleeveless', name: 'The Prodigy', blurb: 'Fast feet and big swings. Goes for every line.' },
  { id: 'cap', name: 'Cool Head', blurb: 'Calm under pressure. Never shows a nerve.' },
  { id: 'headband', name: 'Big Server', blurb: 'Big smile, bigger serve.' },
  { id: 'blue', name: 'The Showman', blurb: 'Plays for the crowd. Expect the unexpected.' },
  { id: 'maroon', name: 'The Stylist', blurb: 'Clean lines and clean shots.' },
  { id: 'neymar', name: 'The Striker', blurb: 'A guest from the football pitch, still in his boots.' },
].map((entry) => ({ ...entry, image: siteImage(`players/${entry.id}.webp`) }));

/** Whether the game has this character yet. */
export function isPlayable(id: string): id is Character {
  return (CHARACTERS as readonly string[]).includes(id);
}

export function rosterEntry(id: string): RosterEntry | undefined {
  return ROSTER.find((entry) => entry.id === id);
}

export const VENUE_IMAGE: Record<Venue, string> = {
  beach: siteImage('venues/beach.webp'),
  paris: siteImage('venues/paris.webp'),
  sydney: siteImage('venues/sydney.webp'),
};

/** Colour of each venue's surface label, readable on the dark page. */
export const SURFACE_COLOR: Record<Venue, string> = {
  beach: '#ff9a4a',
  paris: '#8fd47f',
  sydney: '#6ea8ff',
};

/** A player who stands in front of each venue's picture. */
export const VENUE_PLAYER: Record<Venue, string> = {
  beach: 'nadal',
  paris: 'federer',
  sydney: 'max',
};
