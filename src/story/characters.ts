/**
 * The story's cast: eleven original characters, plus you.
 *
 * Six of them never pick up a racket in a match (your coach, your best
 * friend, the groundskeeper, a journalist, an agent, the shop owner). The
 * other five are players from the collection, so the rivals you talk to in
 * the story are the same people you play on court.
 *
 * Every character has a bond with you (0-10). For friends it is how close
 * you are; for rivals it is how much they respect you. Choices in dialogue
 * and results on court move it, and it changes later scenes and the ending.
 */

import { DEFAULT_AVATAR } from '../game/avatar';
import type { Avatar } from '../game/avatar';
import { rosterPlayer } from '../career/roster';

export type StoryCharacter = {
  id: string;
  name: string;
  /** Short role: "Coach", "Rival". */
  role: string;
  /** 'bond' for friends, 'respect' for rivals: only the label differs. */
  bondKind: 'bond' | 'respect';
  startBond: number;
  color: string;
  avatar: Avatar;
  /** One line for the People list. */
  blurb: string;
  /** The collection player they are, if any. */
  rosterId?: string;
  /** Chapter they are introduced in: hidden from the People list before it. */
  introChapter: number;
};

const look = (a: Partial<Avatar>): Avatar => ({ ...DEFAULT_AVATAR, character: 'custom', ...a });

/** A collection player as a story character: their look comes from the roster. */
function fromRoster(
  rosterId: string,
  rest: Omit<StoryCharacter, 'avatar' | 'color' | 'name' | 'rosterId'> & { name?: string },
): StoryCharacter {
  const p = rosterPlayer(rosterId);
  return {
    ...rest,
    rosterId,
    name: rest.name ?? (p ? `${p.firstName} ${p.lastName}` : rosterId),
    color: p?.color ?? '#888888',
    avatar: p?.avatar ?? look({}),
  };
}

export const STORY_CHARACTERS: StoryCharacter[] = [
  {
    id: 'rosa',
    name: 'Rosa Vidal',
    role: 'Coach',
    bondKind: 'bond',
    startBond: 3,
    color: '#1c2230',
    avatar: look({ hairStyle: 'ponytail', hairColor: '#4a2f1d', skin: '#d9a377', shirtDesign: 'plain', shorts: '#1c2230', jacket: '#24365c', face: 'focused', eyes: '#3b2414', height: 0.1 }),
    blurb: 'Former tour player who runs the Solano Academy. Promises nothing; notices everything.',
    introChapter: 1,
  },
  {
    id: 'sam',
    name: 'Sam Achebe',
    role: 'Best friend',
    bondKind: 'bond',
    startBond: 6,
    color: '#14b8b0',
    avatar: look({ hairStyle: 'afro', hairColor: '#1c1814', skin: '#8d5a3b', shirtDesign: 'number', shirtNumber: 9, shirtAccent: '#f4f7fa', shorts: '#24365c', face: 'happy', build: -0.1 }),
    blurb: 'Your hitting partner since you were nine. Loud laugh, big heart, terrible backhand.',
    introChapter: 1,
  },
  {
    id: 'teo',
    name: 'Teo Marín',
    role: 'Groundskeeper',
    bondKind: 'bond',
    startBond: 4,
    color: '#37b46b',
    avatar: look({ hairStyle: 'short', hairColor: '#d9d9d9', skin: '#b97f55', shirtDesign: 'plain', shorts: '#7a4b2a', jacket: '#37b46b', accessory: 'cap', facialHair: 'full', face: 'happy', build: 0.3, height: -0.3 }),
    blurb: 'Has looked after the Port Solano courts for forty years. Knows every crack in them.',
    introChapter: 1,
  },
  {
    id: 'priya',
    name: 'Priya Shah',
    role: 'Journalist',
    bondKind: 'bond',
    startBond: 3,
    color: '#9b51e0',
    avatar: look({ hairStyle: 'long', hairColor: '#1c1814', skin: '#b97f55', shirtDesign: 'plain', shorts: '#1c2230', jacket: '#9b51e0', face: 'happy', eyes: '#4a2f1d' }),
    blurb: 'Writes for The Baseline. Spots talent early and asks the question you hoped she would not.',
    introChapter: 2,
  },
  {
    id: 'dani',
    name: 'Dani Ortiz',
    role: 'Shop owner',
    bondKind: 'bond',
    startBond: 3,
    color: '#ff8a1f',
    avatar: look({ hairStyle: 'short', hairColor: '#b5502b', skin: '#e8b48f', shirtDesign: 'stripes', shirtAccent: '#1c2230', shorts: '#1c2230', face: 'focused', wristbands: true }),
    blurb: 'Runs Ortiz Sports and restrings rackets faster than anyone alive.',
    introChapter: 2,
  },
  {
    id: 'marlowe',
    name: 'Marlowe Reed',
    role: 'Agent',
    bondKind: 'bond',
    startBond: 3,
    color: '#1c2230',
    avatar: look({ hairStyle: 'short', hairColor: '#7a4b2a', skin: '#f6d3b3', shirtDesign: 'plain', shirtAccent: '#f4f7fa', shorts: '#1c2230', jacket: '#1c2230', face: 'cool', shoes: '#1c2230', socks: '#1c2230', facialHair: 'stubble', height: 0.2 }),
    blurb: 'Sports agent. Talks fast, smiles faster, and is usually right about money.',
    introChapter: 3,
  },
  fromRoster('tomas-reyes', {
    id: 'tomas',
    name: 'Tomás Reyes',
    role: 'First rival',
    bondKind: 'respect',
    startBond: 2,
    blurb: '“Dinamita.” The loudest player in Port Solano, and maybe the most fun.',
    introChapter: 1,
  }),
  fromRoster('aria-castellane', {
    id: 'aria',
    role: 'Rival',
    bondKind: 'respect',
    startBond: 1,
    blurb: '“Comet.” The prodigy everyone calls the future. She has decided you are in her way.',
    introChapter: 2,
  }),
  fromRoster('viktor-holm', {
    id: 'viktor',
    role: 'Tour veteran',
    bondKind: 'respect',
    startBond: 3,
    blurb: '“The Viking.” Guards the gate to the professional tour. Bakes excellent bread.',
    introChapter: 4,
  }),
  fromRoster('zara-quinn', {
    id: 'zara',
    role: 'World No. 1',
    bondKind: 'respect',
    startBond: 2,
    blurb: '“Queen of the Court.” Number one in the world, and in no hurry to share.',
    introChapter: 5,
  }),
  fromRoster('augustin-duval', {
    id: 'duval',
    role: 'Legend',
    bondKind: 'respect',
    startBond: 3,
    blurb: '“The Maestro.” Twenty years at the top, playing his final season.',
    introChapter: 6,
  }),
];

/** You, the player: drawn from the career, never voiced. */
export const YOU = 'you';

export function storyCharacter(id: string): StoryCharacter | undefined {
  return STORY_CHARACTERS.find((c) => c.id === id);
}

export const BOND_MAX = 10;

export function bondLabel(c: StoryCharacter, value: number): string {
  if (c.bondKind === 'respect') {
    return value >= 8 ? 'Deep respect' : value >= 5 ? 'Respect' : value >= 3 ? 'Wary' : 'Dismissive';
  }
  return value >= 8 ? 'Inseparable' : value >= 6 ? 'Close' : value >= 4 ? 'Friendly' : value >= 2 ? 'Distant' : 'Strained';
}
