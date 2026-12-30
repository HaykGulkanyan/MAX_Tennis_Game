/**
 * The nine ready-made guest characters: a model each (public/models/<id>.glb)
 * and a picture for the menu (public/site/players/<id>.webp). Always open, and
 * playable in quick matches and online; the career has its own cast.
 */

import { READY_MADE } from '../../game/avatar';
import type { Character } from '../../game/avatar';
import { siteImage } from './roster';

export type GuestId = Exclude<Character, 'max' | 'custom'>;

const INFO: Record<GuestId, { name: string; blurb: string }> = {
  federer: { name: 'The Classic', blurb: 'All white, every time. Smooth from every part of the court.' },
  nadal: { name: 'The Grinder', blurb: 'Runs down every ball and never gives a point away.' },
  novak: { name: 'The Wall', blurb: 'Gets everything back. You will have to hit one more.' },
  sleeveless: { name: 'The Prodigy', blurb: 'Fast feet and big swings. Goes for every line.' },
  cap: { name: 'Cool Head', blurb: 'Calm under pressure. Never shows a nerve.' },
  headband: { name: 'Big Server', blurb: 'Big smile, bigger serve.' },
  blue: { name: 'The Showman', blurb: 'Plays for the crowd. Expect the unexpected.' },
  maroon: { name: 'The Stylist', blurb: 'Clean lines and clean shots.' },
  neymar: { name: 'The Striker', blurb: 'A guest from the football pitch, still in his boots.' },
};

export type Guest = { id: GuestId; name: string; blurb: string; image: string };

export const GUESTS: Guest[] = READY_MADE.filter((id): id is GuestId => id !== 'max').map((id) => ({
  id,
  ...INFO[id],
  image: siteImage(`players/${id}.webp`),
}));

export function guest(id: string): Guest | undefined {
  return GUESTS.find((g) => g.id === id);
}
