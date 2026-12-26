/**
 * Plain data for the career: nationalities, playstyles, and the items a
 * player can own (rackets and outfits): bought in the shop, or earned through
 * wins, the story and sponsors. The dearest items are there to give a long
 * career something to save for.
 */

import type { Avatar, RacketModel } from '../game/avatar';
import type { AttributeKey, Attributes } from '../game/rules';
import type { Requirement } from './requirements';

export const NATIONALITIES: { code: string; name: string; flag: string }[] = [
  { code: 'AR', name: 'Argentina', flag: '\u{1F1E6}\u{1F1F7}' },
  { code: 'AU', name: 'Australia', flag: '\u{1F1E6}\u{1F1FA}' },
  { code: 'AM', name: 'Armenia', flag: '\u{1F1E6}\u{1F1F2}' },
  { code: 'AT', name: 'Austria', flag: '\u{1F1E6}\u{1F1F9}' },
  { code: 'BE', name: 'Belgium', flag: '\u{1F1E7}\u{1F1EA}' },
  { code: 'BR', name: 'Brazil', flag: '\u{1F1E7}\u{1F1F7}' },
  { code: 'CA', name: 'Canada', flag: '\u{1F1E8}\u{1F1E6}' },
  { code: 'CL', name: 'Chile', flag: '\u{1F1E8}\u{1F1F1}' },
  { code: 'CN', name: 'China', flag: '\u{1F1E8}\u{1F1F3}' },
  { code: 'HR', name: 'Croatia', flag: '\u{1F1ED}\u{1F1F7}' },
  { code: 'CZ', name: 'Czechia', flag: '\u{1F1E8}\u{1F1FF}' },
  { code: 'DK', name: 'Denmark', flag: '\u{1F1E9}\u{1F1F0}' },
  { code: 'EG', name: 'Egypt', flag: '\u{1F1EA}\u{1F1EC}' },
  { code: 'FI', name: 'Finland', flag: '\u{1F1EB}\u{1F1EE}' },
  { code: 'FR', name: 'France', flag: '\u{1F1EB}\u{1F1F7}' },
  { code: 'DE', name: 'Germany', flag: '\u{1F1E9}\u{1F1EA}' },
  { code: 'GR', name: 'Greece', flag: '\u{1F1EC}\u{1F1F7}' },
  { code: 'HU', name: 'Hungary', flag: '\u{1F1ED}\u{1F1FA}' },
  { code: 'IN', name: 'India', flag: '\u{1F1EE}\u{1F1F3}' },
  { code: 'IE', name: 'Ireland', flag: '\u{1F1EE}\u{1F1EA}' },
  { code: 'IT', name: 'Italy', flag: '\u{1F1EE}\u{1F1F9}' },
  { code: 'JP', name: 'Japan', flag: '\u{1F1EF}\u{1F1F5}' },
  { code: 'KE', name: 'Kenya', flag: '\u{1F1F0}\u{1F1EA}' },
  { code: 'KR', name: 'South Korea', flag: '\u{1F1F0}\u{1F1F7}' },
  { code: 'MA', name: 'Morocco', flag: '\u{1F1F2}\u{1F1E6}' },
  { code: 'MX', name: 'Mexico', flag: '\u{1F1F2}\u{1F1FD}' },
  { code: 'NL', name: 'Netherlands', flag: '\u{1F1F3}\u{1F1F1}' },
  { code: 'NZ', name: 'New Zealand', flag: '\u{1F1F3}\u{1F1FF}' },
  { code: 'NG', name: 'Nigeria', flag: '\u{1F1F3}\u{1F1EC}' },
  { code: 'NO', name: 'Norway', flag: '\u{1F1F3}\u{1F1F4}' },
  { code: 'PL', name: 'Poland', flag: '\u{1F1F5}\u{1F1F1}' },
  { code: 'PT', name: 'Portugal', flag: '\u{1F1F5}\u{1F1F9}' },
  { code: 'RO', name: 'Romania', flag: '\u{1F1F7}\u{1F1F4}' },
  { code: 'SN', name: 'Senegal', flag: '\u{1F1F8}\u{1F1F3}' },
  { code: 'RS', name: 'Serbia', flag: '\u{1F1F7}\u{1F1F8}' },
  { code: 'ZA', name: 'South Africa', flag: '\u{1F1FF}\u{1F1E6}' },
  { code: 'ES', name: 'Spain', flag: '\u{1F1EA}\u{1F1F8}' },
  { code: 'SE', name: 'Sweden', flag: '\u{1F1F8}\u{1F1EA}' },
  { code: 'CH', name: 'Switzerland', flag: '\u{1F1E8}\u{1F1ED}' },
  { code: 'TR', name: 'Turkey', flag: '\u{1F1F9}\u{1F1F7}' },
  { code: 'UA', name: 'Ukraine', flag: '\u{1F1FA}\u{1F1E6}' },
  { code: 'GB', name: 'United Kingdom', flag: '\u{1F1EC}\u{1F1E7}' },
  { code: 'US', name: 'United States', flag: '\u{1F1FA}\u{1F1F8}' },
];

export function nationality(code: string): { code: string; name: string; flag: string } {
  return NATIONALITIES.find((n) => n.code === code) ?? { code, name: code, flag: '\u{1F3F3}\u{FE0F}' };
}

export const MIN_AGE = 16;
export const MAX_AGE = 24;

// --- Playstyles ------------------------------------------------------------------

export const PLAYSTYLES = ['baseliner', 'counterpuncher', 'all-court', 'serve-volley'] as const;
export type Playstyle = (typeof PLAYSTYLES)[number];

/** Starting attributes: a raw rookie with a clear identity. Each sums to 420. */
export const PLAYSTYLE_INFO: Record<Playstyle, { label: string; blurb: string; start: Attributes }> = {
  baseliner: {
    label: 'Aggressive baseliner',
    blurb: 'Big forehand, big power. Dictates from the back of the court.',
    start: { forehand: 50, backhand: 44, serve: 42, volley: 32, speed: 40, stamina: 42, accuracy: 40, power: 52, reflexes: 40, consistency: 38 },
  },
  counterpuncher: {
    label: 'Defensive counterpuncher',
    blurb: 'Fast, fit and patient. Gets everything back and waits for the mistake.',
    start: { forehand: 40, backhand: 44, serve: 36, volley: 32, speed: 50, stamina: 50, accuracy: 42, power: 32, reflexes: 46, consistency: 48 },
  },
  'all-court': {
    label: 'All-court player',
    blurb: 'No weakness to target. Comfortable anywhere, adapts to anyone.',
    start: { forehand: 43, backhand: 42, serve: 42, volley: 42, speed: 42, stamina: 42, accuracy: 42, power: 42, reflexes: 42, consistency: 41 },
  },
  'serve-volley': {
    label: 'Serve-and-volley specialist',
    blurb: 'Huge serve, quick hands. Rushes the net and ends points fast.',
    start: { forehand: 40, backhand: 34, serve: 54, volley: 52, speed: 42, stamina: 36, accuracy: 40, power: 46, reflexes: 44, consistency: 32 },
  },
};

// --- Items -------------------------------------------------------------------------

export type ItemKind = 'racket' | 'outfit';

export type Item = {
  id: string;
  kind: ItemKind;
  label: string;
  blurb: string;
  /** Shop price; 0 = not sold, only earned. */
  price: number;
  /** Earned through the career instead of (or as well as) bought. */
  unlock?: Requirement;
  /** Given by a story mission instead: how to earn it, for the locked card. */
  storyHint?: string;
  /** Rackets: the frame model they set. */
  racketModel?: RacketModel;
  /** Rackets: attribute bonuses while equipped. */
  bonus?: Partial<Record<AttributeKey, number>>;
  /** Outfits: the look they apply. */
  outfit?: Partial<Avatar> & { color?: string };
};

export const ITEMS: Item[] = [
  { id: 'racket-club', kind: 'racket', label: 'Club 100', blurb: 'Your first racket. Honest and forgiving.', price: 0, racketModel: 'club', bonus: {} },
  { id: 'racket-control', kind: 'racket', label: 'Control 95', blurb: 'Small head, pinpoint placement.', price: 600, racketModel: 'control', bonus: { accuracy: 4, consistency: 2, power: -1 } },
  { id: 'racket-power', kind: 'racket', label: 'Power 110', blurb: 'Oversized head. The ball flies off it.', price: 600, racketModel: 'power', bonus: { power: 5, serve: 2, accuracy: -2 } },
  { id: 'racket-spin', kind: 'racket', label: 'Spin 98', blurb: 'Open strings that grab the ball. Earned, not bought.', price: 0, racketModel: 'spin', bonus: { forehand: 3, backhand: 2, consistency: 2 }, unlock: { kind: 'wins', n: 5 } },
  { id: 'racket-volt', kind: 'racket', label: 'Volt Surge 102', blurb: 'Your first sponsor racket. Big sweet spot, extra pop.', price: 0, racketModel: 'power', bonus: { power: 3, forehand: 2, serve: 1 }, storyHint: 'Story: choose Volt in “First Offers”' },
  { id: 'racket-tour', kind: 'racket', label: 'Tour Pro 97', blurb: 'What the best players use. Rewards clean timing.', price: 2500, racketModel: 'tour', bonus: { accuracy: 3, power: 3, reflexes: 2, volley: 2 } },

  { id: 'racket-carbon', kind: 'racket', label: 'Carbon Zero 98', blurb: 'Light, stiff and very expensive. Fast hands love it.', price: 6000, racketModel: 'tour', bonus: { reflexes: 5, volley: 4, speed: 2, accuracy: 2 } },
  { id: 'racket-aurum', kind: 'racket', label: 'Aurum 100', blurb: 'Hand-finished frame. Does everything, and knows it.', price: 15000, racketModel: 'tour', bonus: { forehand: 4, backhand: 4, serve: 3, accuracy: 2, consistency: 2 } },
  { id: 'racket-legend', kind: 'racket', label: 'The Legend 98', blurb: 'One made each year. The waiting list is longer than most careers.', price: 40000, racketModel: 'tour', bonus: { forehand: 4, backhand: 3, serve: 3, power: 3, accuracy: 3, consistency: 2 } },
  { id: 'racket-apex', kind: 'racket', label: 'Apex Precision', blurb: 'Strung by the people who make the strings.', price: 0, racketModel: 'control', bonus: { accuracy: 6, consistency: 4, backhand: 2 }, storyHint: 'Sponsor: finish the Apex Strings contract' },
  { id: 'racket-volt-pro', kind: 'racket', label: 'Volt Overcharge', blurb: 'Made for one player. Not in any shop.', price: 0, racketModel: 'power', bonus: { power: 6, serve: 5, forehand: 4 }, storyHint: 'Sponsor: finish Volt’s “Full charge” contract' },

  { id: 'outfit-starter', kind: 'outfit', label: 'Starter whites', blurb: 'Plain, clean, ready to work.', price: 0, outfit: { color: '#f4f7fa', shirtDesign: 'plain', shorts: '#f4f7fa', shoes: '#f4f7fa', socks: '#f4f7fa', jacket: '' } },
  { id: 'outfit-club', kind: 'outfit', label: 'Club colours', blurb: 'The kit of your local club.', price: 0, outfit: { color: '#2f7fe8', shirtDesign: 'hoops', shirtAccent: '#f4f7fa', shorts: '#24365c', socks: '#f4f7fa' } },
  { id: 'outfit-midnight', kind: 'outfit', label: 'Midnight Pro', blurb: 'All black with a gold trim. For night sessions.', price: 0, unlock: { kind: 'wins', n: 15 }, outfit: { color: '#1c2230', shirtDesign: 'sash', shirtAccent: '#f0b429', shorts: '#1c2230', shoes: '#1c2230', socks: '#1c2230', jacket: '#1c2230' } },
  { id: 'outfit-sunrise', kind: 'outfit', label: 'Sunrise Tour', blurb: 'Bright and bold. Hard to miss on court.', price: 400, outfit: { color: '#ff8a1f', shirtDesign: 'stripes', shirtAccent: '#f4f7fa', shorts: '#1c2230', shoes: '#ff8a1f', socks: '#f4f7fa' } },
  { id: 'outfit-pastel', kind: 'outfit', label: 'Pastel Club', blurb: 'Soft mint and cream. Hits harder than it looks.', price: 900, outfit: { color: '#9fdcc0', shirtDesign: 'sash', shirtAccent: '#fff6e0', shorts: '#fff6e0', shoes: '#f4f7fa', socks: '#9fdcc0', jacket: '' } },
  { id: 'outfit-crimson', kind: 'outfit', label: 'Crimson Night', blurb: 'For players who like finals.', price: 1800, outfit: { color: '#a51d2d', shirtDesign: 'hoops', shirtAccent: '#1c2230', shorts: '#1c2230', shoes: '#a51d2d', socks: '#1c2230', jacket: '#1c2230' } },
  { id: 'outfit-emerald', kind: 'outfit', label: 'Emerald Court', blurb: 'Deep green and cream, cut by a proper tailor.', price: 3500, outfit: { color: '#0f6b4f', shirtDesign: 'sash', shirtAccent: '#fff6e0', shorts: '#fff6e0', shoes: '#0f6b4f', socks: '#fff6e0', jacket: '' } },
  { id: 'outfit-polar', kind: 'outfit', label: 'Polar Night', blurb: 'Ice blue on black, with the jacket to match.', price: 8000, outfit: { color: '#1c2230', shirtDesign: 'hoops', shirtAccent: '#a9dcff', shorts: '#1c2230', shoes: '#a9dcff', socks: '#a9dcff', jacket: '#1c2230' } },
  { id: 'outfit-gold', kind: 'outfit', label: 'Solid Gold', blurb: 'Subtle was never the plan.', price: 20000, outfit: { color: '#f0b429', shirtDesign: 'star', shirtAccent: '#fff6e0', shorts: '#1c2230', shoes: '#f0b429', socks: '#f0b429', jacket: '#1c2230', accessory: 'headband' } },
  { id: 'outfit-kinetic', kind: 'outfit', label: 'Kinetic Sprint', blurb: 'Coral shoes you can hear coming.', price: 0, storyHint: 'Sponsor: finish the Kinetic contract', outfit: { color: '#1c2230', shirtDesign: 'stripes', shirtAccent: '#ff6b8a', shorts: '#1c2230', shoes: '#ff6b8a', socks: '#f4f7fa', jacket: '' } },
  { id: 'outfit-solaris', kind: 'outfit', label: 'Solaris Heat', blurb: 'Sunset orange to gold.', price: 0, storyHint: 'Sponsor: finish Solaris’s “Heatwave” contract', outfit: { color: '#ff9d3c', shirtDesign: 'star', shirtAccent: '#fff0a8', shorts: '#f4f7fa', shoes: '#ff9d3c', socks: '#fff0a8', jacket: '' } },
  { id: 'outfit-northline-tour', kind: 'outfit', label: 'Northline Expedition', blurb: 'The kit they only make for the top fifty.', price: 0, storyHint: 'Sponsor: finish Northline’s rankings contract', outfit: { color: '#16346b', shirtDesign: 'sash', shirtAccent: '#6ea8ff', shorts: '#16346b', shoes: '#f4f7fa', socks: '#6ea8ff', jacket: '#16346b' } },
  { id: 'outfit-champion', kind: 'outfit', label: 'Champion’s whites', blurb: 'Tournament whites with a crest. Earned by winning a title.', price: 0, unlock: { kind: 'tournaments', n: 1 }, outfit: { color: '#f4f7fa', shirtDesign: 'star', shirtAccent: '#f0b429', shorts: '#f4f7fa', shoes: '#f4f7fa', socks: '#f4f7fa', jacket: '#f4f7fa', accessory: 'headband' } },
  { id: 'outfit-northline', kind: 'outfit', label: 'Northline Harbour kit', blurb: 'Your first sponsor kit. Navy and white, sharp lines.', price: 0, storyHint: 'Story: choose Northline in “First Offers”', outfit: { color: '#24365c', shirtDesign: 'stripes', shirtAccent: '#f4f7fa', shorts: '#f4f7fa', shoes: '#f4f7fa', socks: '#24365c', jacket: '' } },
  { id: 'outfit-lumiere', kind: 'outfit', label: 'Lumière Lawn', blurb: 'Garden green and white, for the Lumière champion.', price: 0, storyHint: 'Story: win the Lumière Grass Championship', outfit: { color: '#37b46b', shirtDesign: 'sash', shirtAccent: '#f4f7fa', shorts: '#f4f7fa', shoes: '#f4f7fa', socks: '#37b46b', jacket: '' } },
  { id: 'outfit-harbour', kind: 'outfit', label: 'Harbour Lights', blurb: 'Teal and gold, for the Harbour Masters champion.', price: 0, storyHint: 'Story: win the Harbour Masters', outfit: { color: '#14b8b0', shirtDesign: 'hoops', shirtAccent: '#f0b429', shorts: '#1c2230', shoes: '#14b8b0', socks: '#f4f7fa', jacket: '' } },
  { id: 'outfit-crown', kind: 'outfit', label: 'The Crown', blurb: 'Royal purple and gold. Only one player each year wears it.', price: 0, storyHint: 'Story: win the Crown Championship', outfit: { color: '#9b51e0', shirtDesign: 'star', shirtAccent: '#f0b429', shorts: '#1c2230', shoes: '#f0b429', socks: '#f4f7fa', jacket: '#1c2230', accessory: 'headband' } },
];

export function item(id: string): Item | undefined {
  return ITEMS.find((i) => i.id === id);
}

/** The kit every new career starts with. */
export const STARTER_ITEMS = ['racket-club', 'outfit-starter', 'outfit-club'];
