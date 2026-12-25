/**
 * Everything that is spoken in the game, as text: who says it, in which
 * voice. Shared by the game (to find a line's recording) and by
 * art/voices/build_voices.mjs (to make the recordings), so the two agree.
 *
 * The recordings live in public/voices/<clip id>.m4a. A clip's id is made from
 * its voice and its words, so changing either needs a new recording;
 * test/voices.check.ts fails when one is missing.
 */

import { ROSTER_PLAYERS } from '../career/roster';
import { pointCall } from '../game/tennisScore';
import type { PlayerSide } from '../game/types';
import { SCENES } from '../story/scenes';
import type { Line } from '../story/types';

/** A voice of the Kokoro model, and how fast it speaks. */
export type Voice = { id: string; speed: number };
export type Clip = { voice: Voice; text: string };

const v = (id: string, speed = 1): Voice => ({ id, speed });

/** One actor per character. The main cast get the best voices, all different. */
const CAST: Record<string, Voice> = {
  narrator: v('bm_george', 0.95),
  rosa: v('af_bella', 0.95),
  sam: v('am_puck', 1.06),
  teo: v('bm_lewis', 0.9),
  priya: v('bf_emma', 1.05),
  dani: v('af_alloy'),
  marlowe: v('am_michael', 1.08),
  tomas: v('am_fenrir', 1.06),
  aria: v('af_heart'),
  viktor: v('am_onyx', 0.9),
  zara: v('af_sarah'),
  duval: v('bm_daniel', 0.9),
  'leo-brandt': v('am_liam'),
  'nia-okafor': v('af_nova'),
  'kai-moana': v('am_echo'),
  'pippa-lowe': v('bf_alice'),
  'jun-takeda': v('am_eric', 0.92),
  'sofia-marchetti': v('af_sky', 1.05),
  'rafiq-haddad': v('am_echo', 0.92),
  'elin-sundqvist': v('bf_lily'),
  'diego-fuentes': v('am_eric', 0.95),
  'mateo-silva': v('am_liam', 1.05),
  'amara-diallo': v('af_aoede'),
  'ingrid-halvorsen': v('af_river', 0.95),
  'nikolai-varga': v('bm_daniel'),
  'celeste-moreau': v('bf_isabella', 0.95),
  'hiro-nakamura': v('am_michael', 0.92),
};

// Of the voices we tried, this one ends one-word calls ("Net!") cleanly.
const UMPIRE = v('bm_fable', 0.95);

/** Whether a speaker has been cast. */
export function hasVoice(who: string): boolean {
  return who in CAST;
}

/**
 * Words the voice model gets wrong, spelled the way they sound. Only the
 * recordings use these; subtitles keep the real spelling.
 */
const SAY_AS: Record<string, string> = {
  Hm: 'Hmm',
  Ey: 'Hey',
  Dinamita: 'Deena-meeta',
  abuela: 'abwella',
  Abuela: 'Abwella',
  Augustin: 'Augoostan',
  Castellane: 'Casta-lahn',
  Celeste: 'Sellest',
  Céleste: 'Sellest',
  Diallo: 'Deeahlo',
  Elin: 'Ellin',
  Ferreira: 'Ferraira',
  Halvorsen: 'Hal-vorsen',
  Hiro: 'Heero',
  Isabella: 'Izza-bella',
  Jun: 'Joon',
  Marchetti: 'Mar-ketti',
  Moana: 'Mo-ahna',
  Moreau: 'Moh-roe',
  Nakamura: 'Nakamoora',
  Priya: 'Preeya',
  Reyes: 'Rayess',
  Seo: 'Suh',
  Takeda: 'Tah-kehda',
  Teo: 'Tayo',
  Vidal: 'Vee-dahl',
};
const pronounce = (text: string) => text.replace(/\p{L}+/gu, (word) => SAY_AS[word] ?? word);

/** A stable id from the voice and the words (FNV-1a, two seeds). */
export function clipId(clip: Clip): string {
  const s = `${clip.voice.id}|${clip.voice.speed}|${clip.text}`;
  const hash = (seed: number) => {
    let h = seed;
    for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
    return (h >>> 0).toString(36).padStart(7, '0');
  };
  return hash(2166136261) + hash(1540483477);
}

// --- Story ---------------------------------------------------------------------------

/**
 * What is said aloud. Your name is yours to choose, so it cannot be recorded:
 * it is left out where it is only an address ("Hey, {first}!"), and lines
 * that need it carry their own `spoken` wording.
 */
export function spokenText(line: Line): string {
  return (line.spoken ?? line.text)
    .replace(/,? \{(first|last|name|nick)\}(?=[.,!?])/g, '')
    .replace(/^\.\.\./, '')
    .replace(/’/g, "'")
    // A word in capitals would be spelled out letter by letter.
    .replace(/\b[A-Z][A-Z']+\b/g, (word) => word[0] + word.slice(1).toLowerCase());
}

/** The recording of a line, or null for your own lines and choices. */
export function storyClip(line: Line): Clip | null {
  const voice = CAST[line.who];
  return voice && line.text ? { voice, text: pronounce(spokenText(line)) } : null;
}

export function allStoryClips(): Clip[] {
  const walk = (lines: Line[]): Line[] => lines.flatMap((l) => [l, ...(l.choices ?? []).flatMap((c) => walk(c.reply ?? []))]);
  return SCENES.flatMap((s) => walk(s.lines)).flatMap((l) => storyClip(l) ?? []);
}

// --- Umpire -----------------------------------------------------------------------------

export type CallReason = 'out' | 'net' | 'double-fault' | null;

/** Names the umpire has recorded. Anyone else is called without a name. */
const NAMES = new Map(
  [...ROSTER_PLAYERS.map((p) => `${p.firstName} ${p.lastName}`), 'Max', 'Computer'].map((name) => [name.toLowerCase(), name]),
);
const known = (name: string) => NAMES.get(name.trim().toLowerCase());

const REASON: Record<Exclude<CallReason, null>, string> = { out: 'Out!', net: 'Net!', 'double-fault': 'Double fault.' };
export const FAULT_CALL = ['Fault.'];
export const letCall = (second: boolean) => [second ? 'Let. Second serve.' : 'Let. First serve.'];

const WORDS = ['love', 'one', 'two', 'three', 'four', 'five', 'six', 'seven'];
const ORDINALS = ['first', 'second', 'third', 'fourth', 'fifth'];
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const games = (n: number) => `${WORDS[n]} ${n === 1 ? 'game' : 'games'}`;
const gamesScore = (a: number, b: number) =>
  a === b ? `${cap(games(a))} all.` : `${cap(games(Math.max(a, b)))} to ${WORDS[Math.min(a, b)]}.`;

const advantage = (name?: string) => (name ? `Advantage, ${name}!` : '');
const gameTo = (name?: string) => (name ? `Game, ${name}.` : 'Game.');
const leads = (name?: string) => (name ? `${name} leads.` : '');
const setTo = (n: number) => `Game, and ${ORDINALS[n - 1] ?? 'the'} set.`;
const matchTo = (name?: string) => (name ? `Game, set and match, ${name}!` : 'Game, set and match!');

/** A call is a few short recordings played one after another. */
const call = (reason: CallReason, ...parts: string[]) => [reason ? REASON[reason] : '', ...parts].filter(Boolean);

type Names = readonly [string, string];

export function pointLines(points: readonly [number, number], server: PlayerSide, names: Names, reason: CallReason, tiebreak = false): string[] {
  const text = pointCall(points, server, names, tiebreak);
  if (!text.startsWith('Advantage')) return call(reason, text);
  const side: PlayerSide = points[0] > points[1] ? 0 : 1;
  // Without a recorded name, the way club umpires say it.
  return call(reason, advantage(known(names[side])) || (side === server ? 'Advantage, server.' : 'Advantage, receiver.'));
}

export function gameLines(winner: PlayerSide, score: readonly [number, number], names: Names, reason: CallReason): string[] {
  const [a, b] = score;
  const leader = a === b ? undefined : known(names[a > b ? 0 : 1]);
  return call(reason, gameTo(known(names[winner])), leads(leader), gamesScore(a, b));
}

export function setLines(winner: PlayerSide, n: number, score: readonly [number, number], names: Names, reason: CallReason): string[] {
  const name = known(names[winner]);
  return call(reason, setTo(n), name ? `${name}.` : '', gamesScore(score[0], score[1]));
}

export function matchLines(winner: PlayerSide, names: Names): string[] {
  return [matchTo(known(names[winner]))];
}

export const umpireClip = (text: string): Clip => ({ voice: UMPIRE, text: pronounce(text) });

/** Every umpire recording. A tie-break past 15 points a side goes uncalled. */
export function allUmpireClips(): Clip[] {
  const out = new Set<string>([...Object.values(REASON), ...FAULT_CALL, ...letCall(true), ...letCall(false)]);
  out.add('Advantage, server.').add('Advantage, receiver.').add(gameTo()).add(matchTo());
  for (let i = 1; i <= ORDINALS.length; i++) out.add(setTo(i));
  for (const n of NAMES.values()) [advantage(n), gameTo(n), leads(n), `${n}.`, matchTo(n)].forEach((t) => out.add(t));
  const nobody: Names = ['', ''];
  const add = (points: [number, number], tiebreak: boolean) => {
    if (points[0] + points[1] > 0) pointLines(points, 0, nobody, null, tiebreak).forEach((t) => out.add(t));
  };
  for (let a = 0; a <= 3; a++) for (let b = 0; b <= 3; b++) add([a, b], false);
  // Tie-breaks go to seven or ten points; past nine-all they are always close.
  for (let a = 0; a <= 15; a++) for (let b = 0; b <= 15; b++) if ((a <= 9 && b <= 9) || Math.abs(a - b) <= 1) add([a, b], true);
  for (let a = 0; a <= 7; a++) for (let b = 0; b <= a; b++) if (a > 0) out.add(gamesScore(a, b));
  return [...out].map(umpireClip);
}

/** Every recording the game can ask for, once each. */
export function allClips(): Clip[] {
  return [...new Map([...allStoryClips(), ...allUmpireClips()].map((c) => [clipId(c), c])).values()];
}
