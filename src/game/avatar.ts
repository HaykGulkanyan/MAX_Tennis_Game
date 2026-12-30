/**
 * Player looks: the options the Customize screen offers, and the rules for
 * accepting a look that arrived from another player.
 *
 * Everything here is plain data. The shirt's main colour stays on
 * `PlayerProfile.color`, as before, because the HUD and lobby already show it;
 * everything else about the look lives in `Avatar`.
 *
 * A look travels to the other player inside their profile, which makes it
 * untrusted input: `sanitizeProfile` maps anything unknown back to a default,
 * so a malformed or hostile profile can never break the scene.
 */

import { SHIRT_COLORS } from './constants';
import type { PlayerProfile } from './types';

/**
 * Who the player is. Ready-made characters come with their own kit and model
 * (public/models/<id>.glb); 'custom' is the build-your-own player, which every
 * other option on the Customize screen shapes. Max is the default.
 */
export const READY_MADE = [
  'max', 'federer', 'nadal', 'novak', 'neymar', 'blue', 'maroon', 'headband', 'cap', 'sleeveless',
] as const;
export const CHARACTERS = [...READY_MADE, 'custom'] as const;
export type Character = (typeof CHARACTERS)[number];
export const CHARACTER_LABELS: Record<Character, string> = {
  max: 'Max',
  federer: 'Federer',
  nadal: 'Nadal',
  novak: 'Novak',
  neymar: 'Neymar',
  blue: 'Blue Shirt',
  maroon: 'Maroon Polo',
  headband: 'Headband',
  cap: 'Green Cap',
  sleeveless: 'Sleeveless',
  custom: 'Create your own',
};

export const HAIR_STYLES = ['none', 'short', 'spiky', 'long', 'ponytail', 'afro', 'mohawk'] as const;
export const SHIRT_DESIGNS = ['plain', 'stripes', 'hoops', 'sash', 'star', 'number'] as const;
export const FACES = ['happy', 'focused', 'angry', 'surprised', 'cool'] as const;
/**
 * Headwear. 'wristbands' is kept as a legacy value from when only one extra
 * could be worn; it now maps to `wristbands: true` with no headwear.
 */
export const ACCESSORIES = ['none', 'cap', 'headband', 'wristbands'] as const;
export const HEADWEAR = ['none', 'cap', 'headband'] as const;
export const FACIAL_HAIR = ['none', 'stubble', 'moustache', 'goatee', 'beard', 'full'] as const;
export type FacialHair = (typeof FACIAL_HAIR)[number];
export const FACIAL_HAIR_LABELS: Record<FacialHair, string> = {
  none: 'Clean shaven',
  stubble: 'Stubble',
  moustache: 'Moustache',
  goatee: 'Goatee',
  beard: 'Beard',
  full: 'Full beard',
};

/**
 * Racket frames. Purely the look here (head size and finish); what each one
 * does for your game lives with the shop items in career/catalog.ts.
 */
export const RACKET_MODELS = ['club', 'control', 'power', 'spin', 'tour'] as const;
export type RacketModel = (typeof RACKET_MODELS)[number];
export const RACKET_MODEL_INFO: Record<RacketModel, { label: string; head: number; metal: number; rough: number }> = {
  club: { label: 'Club 100', head: 1, metal: 0.05, rough: 0.6 },
  control: { label: 'Control 95', head: 0.93, metal: 0.2, rough: 0.45 },
  power: { label: 'Power 110', head: 1.12, metal: 0.45, rough: 0.3 },
  spin: { label: 'Spin 98', head: 0.98, metal: 0.25, rough: 0.4 },
  tour: { label: 'Tour Pro 97', head: 0.96, metal: 0.7, rough: 0.22 },
};

export type HairStyle = (typeof HAIR_STYLES)[number];
export type ShirtDesign = (typeof SHIRT_DESIGNS)[number];
export type Face = (typeof FACES)[number];
export type Accessory = (typeof ACCESSORIES)[number];

export const HAIR_STYLE_LABELS: Record<HairStyle, string> = {
  none: 'Bald',
  short: 'Short',
  spiky: 'Spiky',
  long: 'Long',
  ponytail: 'Ponytail',
  afro: 'Afro',
  mohawk: 'Mohawk',
};
export const SHIRT_DESIGN_LABELS: Record<ShirtDesign, string> = {
  plain: 'Plain',
  stripes: 'Stripes',
  hoops: 'Hoops',
  sash: 'Sash',
  star: 'Star',
  number: 'Number',
};
export const FACE_LABELS: Record<Face, string> = {
  happy: 'Happy',
  focused: 'Focused',
  angry: 'Angry',
  surprised: 'Surprised',
  cool: 'Cool',
};
export const ACCESSORY_LABELS: Record<Accessory, string> = {
  none: 'None',
  cap: 'Cap',
  headband: 'Headband',
  wristbands: 'Wristbands',
};

export const SKIN_TONES = ['#f6d3b3', '#e8b48f', '#d9a377', '#b97f55', '#8d5a3b', '#5e3b26'] as const;
export const HAIR_COLORS = [
  '#1c1814', '#4a2f1d', '#7a4b2a', '#d8b46a', '#b5502b', '#d9d9d9', '#2f6fe8', '#e05aa8',
] as const;
/** Second colour for shirt designs, caps and headbands. */
export const ACCENT_COLORS = ['#f4f7fa', '#1c2230', ...SHIRT_COLORS] as const;
export const SHORTS_COLORS = ['#f4f7fa', '#1c2230', '#24365c', '#e8503a', '#8a94a6', '#37b46b'] as const;
export const SHOE_COLORS = ['#f4f7fa', '#1c2230', '#e8503a', '#2f7fe8', '#c8f24a', '#e05aa8', '#ff8a1f'] as const;
export const RACKET_COLORS = ['#22262e', '#e8503a', '#2f7fe8', '#f0b429', '#e05aa8', '#f4f7fa'] as const;
export const SOCK_COLORS = ['#f4f7fa', '#1c2230', '#e8503a', '#2f7fe8', '#c8f24a', '#f0b429'] as const;
export const GRIP_COLORS = ['#f4f7fa', '#1c2230', '#e8503a', '#2f7fe8', '#c8f24a', '#e05aa8'] as const;
export const EYE_COLORS = ['#3b2414', '#6b4423', '#3f6e9e', '#4d7f4a', '#7a7f87'] as const;
/** '' means no jacket. */
export const JACKET_COLORS = ['', '#1c2230', '#f4f7fa', '#24365c', '#e8503a', '#37b46b', '#9b51e0'] as const;

export type Avatar = {
  /** Max, or the custom player the rest of these fields describe. */
  character: Character;
  hairStyle: HairStyle;
  hairColor: string;
  skin: string;
  shirtDesign: ShirtDesign;
  /** Colour of the shirt design (stripes, star, number). */
  shirtAccent: string;
  /** Printed on the shirt when the design is 'number'. */
  shirtNumber: number;
  shorts: string;
  shoes: string;
  face: Face;
  /** Headwear: none, cap or headband ('wristbands' only in old saves). */
  accessory: Accessory;
  racket: string;
  /** Worn as well as any headwear. */
  wristbands: boolean;
  socks: string;
  grip: string;
  eyes: string;
  /** Warm-up jacket colour; '' for none. */
  jacket: string;
  facialHair: FacialHair;
  racketModel: RacketModel;
  /** Body shape, each -1..1 with 0 average: overall height, width, torso and arms, head. */
  height: number;
  build: number;
  upper: number;
  headSize: number;
};

export const DEFAULT_AVATAR: Avatar = {
  character: 'max',
  hairStyle: 'short',
  hairColor: HAIR_COLORS[1],
  skin: SKIN_TONES[2],
  shirtDesign: 'plain',
  shirtAccent: ACCENT_COLORS[0],
  shirtNumber: 7,
  shorts: SHORTS_COLORS[0],
  shoes: SHOE_COLORS[0],
  face: 'happy',
  accessory: 'none',
  racket: RACKET_COLORS[0],
  wristbands: false,
  socks: SOCK_COLORS[0],
  grip: GRIP_COLORS[0],
  eyes: EYE_COLORS[0],
  jacket: '',
  facialHair: 'none',
  racketModel: 'club',
  height: 0,
  build: 0,
  upper: 0,
  headSize: 0,
};

/** The computer opponent's look: sunglasses and a cap, all business. */
export const COMPUTER_AVATAR: Avatar = {
  // Custom, so the computer never looks like you when you play as Max.
  character: 'custom',
  hairStyle: 'none',
  hairColor: HAIR_COLORS[0],
  skin: SKIN_TONES[3],
  shirtDesign: 'sash',
  shirtAccent: '#1c2230',
  shirtNumber: 1,
  shorts: '#1c2230',
  shoes: '#1c2230',
  face: 'cool',
  accessory: 'cap',
  racket: '#f0b429',
  wristbands: false,
  socks: '#1c2230',
  grip: '#1c2230',
  eyes: EYE_COLORS[0],
  jacket: '',
  facialHair: 'none',
  racketModel: 'power',
  height: 0.2,
  build: 0.2,
  upper: 0.2,
  headSize: 0,
};

/** The practice wall's stand-in: deliberately plain grey. */
export const WALL_AVATAR: Avatar = {
  ...DEFAULT_AVATAR,
  character: 'custom',
  hairStyle: 'none',
  skin: '#8a94a6',
  shorts: '#6b7280',
  shoes: '#6b7280',
  face: 'focused',
};

const MAX_NAME_LENGTH = 16;
const HEX_COLOR = /^#[0-9a-f]{6}$/i;

function pick<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return typeof value === 'string' && (allowed as readonly string[]).includes(value)
    ? (value as T)
    : fallback;
}

function color(value: unknown, fallback: string): string {
  return typeof value === 'string' && HEX_COLOR.test(value) ? value : fallback;
}

/** A body slider: -1..1, anything else is average. */
function slider(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? Math.max(-1, Math.min(1, value)) : 0;
}

/** Accept a look from anywhere (storage, the network), filling gaps with defaults. */
export function sanitizeAvatar(raw: unknown): Avatar {
  const a = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  const number = Number(a.shirtNumber);
  return {
    character: pick(a.character, CHARACTERS, DEFAULT_AVATAR.character),
    hairStyle: pick(a.hairStyle, HAIR_STYLES, DEFAULT_AVATAR.hairStyle),
    hairColor: color(a.hairColor, DEFAULT_AVATAR.hairColor),
    skin: color(a.skin, DEFAULT_AVATAR.skin),
    shirtDesign: pick(a.shirtDesign, SHIRT_DESIGNS, DEFAULT_AVATAR.shirtDesign),
    shirtAccent: color(a.shirtAccent, DEFAULT_AVATAR.shirtAccent),
    shirtNumber: Number.isInteger(number) && number >= 0 && number <= 99 ? number : DEFAULT_AVATAR.shirtNumber,
    shorts: color(a.shorts, DEFAULT_AVATAR.shorts),
    shoes: color(a.shoes, DEFAULT_AVATAR.shoes),
    face: pick(a.face, FACES, DEFAULT_AVATAR.face),
    // Old saves wore wristbands *instead of* headwear.
    accessory: a.accessory === 'wristbands' ? 'none' : pick(a.accessory, ACCESSORIES, DEFAULT_AVATAR.accessory),
    racket: color(a.racket, DEFAULT_AVATAR.racket),
    wristbands: a.accessory === 'wristbands' || a.wristbands === true,
    socks: color(a.socks, DEFAULT_AVATAR.socks),
    grip: color(a.grip, DEFAULT_AVATAR.grip),
    eyes: color(a.eyes, DEFAULT_AVATAR.eyes),
    jacket: a.jacket === '' ? '' : color(a.jacket, ''),
    facialHair: pick(a.facialHair, FACIAL_HAIR, DEFAULT_AVATAR.facialHair),
    racketModel: pick(a.racketModel, RACKET_MODELS, DEFAULT_AVATAR.racketModel),
    height: slider(a.height),
    build: slider(a.build),
    upper: slider(a.upper),
    headSize: slider(a.headSize),
  };
}

/** Accept a whole profile from anywhere: a name, a shirt colour and a look. */
export function sanitizeProfile(raw: unknown, fallbackName = ''): PlayerProfile {
  const p = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  const name = typeof p.name === 'string' ? p.name.slice(0, MAX_NAME_LENGTH) : fallbackName;
  return {
    name,
    color: color(p.color, SHIRT_COLORS[0]),
    avatar: sanitizeAvatar(p.avatar),
  };
}

function any<T>(items: readonly T[], random: () => number): T {
  return items[Math.floor(random() * items.length)];
}

/**
 * A random look and shirt colour, for the Randomize button. Max's look is
 * fixed, so randomizing always gives a custom player.
 */
export function randomLook(random: () => number = Math.random): { color: string; avatar: Avatar } {
  return {
    color: any(SHIRT_COLORS, random),
    avatar: {
      character: 'custom',
      hairStyle: any(HAIR_STYLES, random),
      hairColor: any(HAIR_COLORS, random),
      skin: any(SKIN_TONES, random),
      shirtDesign: any(SHIRT_DESIGNS, random),
      shirtAccent: any(ACCENT_COLORS, random),
      shirtNumber: 1 + Math.floor(random() * 99),
      shorts: any(SHORTS_COLORS, random),
      shoes: any(SHOE_COLORS, random),
      face: any(FACES, random),
      accessory: any(HEADWEAR, random),
      racket: any(RACKET_COLORS, random),
      wristbands: random() < 0.4,
      socks: any(SOCK_COLORS, random),
      grip: any(GRIP_COLORS, random),
      eyes: any(EYE_COLORS, random),
      jacket: random() < 0.25 ? any(JACKET_COLORS.slice(1), random) : '',
      facialHair: random() < 0.6 ? 'none' : any(FACIAL_HAIR, random),
      racketModel: 'club',
      height: Math.round((random() * 2 - 1) * 10) / 10,
      build: Math.round((random() * 2 - 1) * 10) / 10,
      upper: Math.round((random() * 2 - 1) * 10) / 10,
      headSize: Math.round((random() * 1 - 0.5) * 10) / 10,
    },
  };
}
