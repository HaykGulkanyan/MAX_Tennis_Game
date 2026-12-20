/**
 * The menu's pictures: venue photos, surface colours, and which player stands
 * in front of each venue. Players are drawn from the real game model by the
 * portrait studio (see ui/portraits.tsx and <PlayerArt> in art.tsx), so every
 * player the menu shows is one you can actually meet in the game.
 */

import type { Venue } from '../../game/venues';

/** A file under public/site/, with the base path the build is served from. */
export function siteImage(path: string): string {
  return `${import.meta.env.BASE_URL}site/${path}`;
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

/** A player who stands in front of each venue's picture ('max' or a roster id). */
export const VENUE_PLAYER: Record<Venue, string> = {
  beach: 'tomas-reyes',
  paris: 'aria-castellane',
  sydney: 'max',
};
