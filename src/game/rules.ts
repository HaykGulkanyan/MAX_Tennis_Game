/**
 * Match rules that vary from match to match: the court surface, the match
 * format, each player's attributes, and the shot types.
 *
 * All of it travels inside the snapshot (`GameSnapshot.config`), so a guest
 * renders the same rules the host plays by, and everything here is plain data
 * that survives a JSON round-trip. Anything that arrives from the network goes
 * through a `sanitize*` function first: a malformed config must never be able
 * to stall a match or crash the simulation.
 */

import type { Venue } from './venues';

// --- Surfaces ---------------------------------------------------------------

export const SURFACES = ['hard', 'clay', 'grass'] as const;
export type Surface = (typeof SURFACES)[number];

export type SurfaceInfo = {
  label: string;
  /** Vertical energy kept by a bounce. Higher = the ball sits up. */
  restitution: number;
  /** Horizontal speed kept by a bounce. Higher = the ball skids through fast. */
  friction: number;
  /** How much a player's acceleration is kept (clay slides, grass grips). */
  grip: number;
  /** One line for menus. */
  blurb: string;
};

/**
 * The three surfaces. Hard is the old tuning exactly, so a hard-court match
 * plays as the game always has. Clay sits the ball up and slows it (rallies
 * get longer, defence pays); grass keeps it low and fast (serves and the first
 * strike win points).
 */
export const SURFACE_INFO: Record<Surface, SurfaceInfo> = {
  hard: {
    label: 'Hard',
    restitution: 0.62,
    friction: 0.86,
    grip: 1,
    blurb: 'True bounce, medium pace. Rewards all-round play.',
  },
  clay: {
    label: 'Clay',
    restitution: 0.74,
    friction: 0.72,
    grip: 0.82,
    blurb: 'High, slow bounce. Long rallies, topspin and patience win.',
  },
  grass: {
    label: 'Grass',
    restitution: 0.46,
    friction: 0.95,
    grip: 0.94,
    blurb: 'Low, fast skid. Big serves and slices are deadly.',
  },
};

/** Each venue's court. */
export const VENUE_SURFACE: Record<Venue, Surface> = {
  beach: 'clay',
  paris: 'grass',
  sydney: 'hard',
};

// --- Match formats ------------------------------------------------------------

export type MatchFormat = {
  /** Sets needed to win the match (1 = one set, 2 = best of three...). */
  setsToWin: number;
  /** Games needed to win a set. */
  gamesPerSet: number;
  /**
   * Whether a set needs a two-game lead. With it, a set reaching
   * `gamesPerSet`-all is settled by a tie-break (if `tiebreak`) or played on.
   */
  winByTwo: boolean;
  /** Play a tie-break at `gamesPerSet`-all. Ignored without `winByTwo`. */
  tiebreak: boolean;
  /** Points needed to win a tie-break (with a two-point lead). */
  tiebreakPoints: number;
  /** Faults, second serves and lets. Off = any serve that lands is in play. */
  serveRules: boolean;
};

export const FORMAT_IDS = ['classic', 'short', 'short3', 'full', 'full3', 'full5'] as const;
export type FormatId = (typeof FORMAT_IDS)[number];

export const FORMATS: Record<FormatId, { label: string; blurb: string; format: MatchFormat }> = {
  classic: {
    label: 'Classic',
    blurb: 'First to 3 games. The original quick match.',
    format: { setsToWin: 1, gamesPerSet: 3, winByTwo: false, tiebreak: false, tiebreakPoints: 7, serveRules: true },
  },
  short: {
    label: 'Short set',
    blurb: 'One set to 4 games, tie-break at 4-all.',
    format: { setsToWin: 1, gamesPerSet: 4, winByTwo: true, tiebreak: true, tiebreakPoints: 7, serveRules: true },
  },
  short3: {
    label: 'Best of 3 short sets',
    blurb: 'Sets to 4 games, tie-breaks at 4-all.',
    format: { setsToWin: 2, gamesPerSet: 4, winByTwo: true, tiebreak: true, tiebreakPoints: 7, serveRules: true },
  },
  full: {
    label: 'Full set',
    blurb: 'One real set to 6 games, tie-break at 6-all.',
    format: { setsToWin: 1, gamesPerSet: 6, winByTwo: true, tiebreak: true, tiebreakPoints: 7, serveRules: true },
  },
  full3: {
    label: 'Best of 3 sets',
    blurb: 'Real tennis. Takes a while.',
    format: { setsToWin: 2, gamesPerSet: 6, winByTwo: true, tiebreak: true, tiebreakPoints: 7, serveRules: true },
  },
  full5: {
    label: 'Best of 5 sets',
    blurb: 'Grand final length. Bring snacks.',
    format: { setsToWin: 3, gamesPerSet: 6, winByTwo: true, tiebreak: true, tiebreakPoints: 7, serveRules: true },
  },
};

export function isFormatId(value: unknown): value is FormatId {
  return typeof value === 'string' && (FORMAT_IDS as readonly string[]).includes(value);
}

// --- Attributes ---------------------------------------------------------------

export const ATTRIBUTE_KEYS = [
  'forehand',
  'backhand',
  'serve',
  'volley',
  'speed',
  'stamina',
  'accuracy',
  'power',
  'reflexes',
  'consistency',
] as const;
export type AttributeKey = (typeof ATTRIBUTE_KEYS)[number];

/** 0-100 each. 50 is an ordinary club player; the old game played like all-50. */
export type Attributes = Record<AttributeKey, number>;

export const ATTRIBUTE_LABELS: Record<AttributeKey, string> = {
  forehand: 'Forehand',
  backhand: 'Backhand',
  serve: 'Serve',
  volley: 'Volley',
  speed: 'Speed',
  stamina: 'Stamina',
  accuracy: 'Accuracy',
  power: 'Power',
  reflexes: 'Reflexes',
  consistency: 'Consistency',
};

export const DEFAULT_ATTRIBUTES: Attributes = {
  forehand: 50,
  backhand: 50,
  serve: 50,
  volley: 50,
  speed: 50,
  stamina: 50,
  accuracy: 50,
  power: 50,
  reflexes: 50,
  consistency: 50,
};

/** -1 at 0, 0 at 50, +1 at 100: the shape every modifier is built on. */
export function attributeFactor(value: number): number {
  return (Math.max(0, Math.min(100, value)) - 50) / 50;
}

export function sanitizeAttributes(raw: unknown): Attributes {
  const out = { ...DEFAULT_ATTRIBUTES };
  if (raw && typeof raw === 'object') {
    for (const key of ATTRIBUTE_KEYS) {
      const value = (raw as Record<string, unknown>)[key];
      if (typeof value === 'number' && Number.isFinite(value)) {
        out[key] = Math.max(0, Math.min(100, Math.round(value)));
      }
    }
  }
  return out;
}

// --- Shot types ----------------------------------------------------------------

export const SHOT_TYPES = ['topspin', 'flat', 'slice', 'lob', 'drop'] as const;
export type ShotType = (typeof SHOT_TYPES)[number];

export function isShotType(value: unknown): value is ShotType {
  return typeof value === 'string' && (SHOT_TYPES as readonly string[]).includes(value);
}

export type ShotSpec = {
  label: string;
  /** Multiplies the shot's speed. */
  speed: number;
  /**
   * Spin, -1 (heavy backspin) to +1 (heavy topspin). Topspin dives in the air
   * and kicks up off the bounce; backspin floats and stays low.
   */
  spin: number;
  /** Extra metres of net clearance the shot aims for. */
  netMargin: number;
  /** Multiplies the random error on where the shot lands. */
  scatter: number;
};

export const SHOT_SPECS: Record<ShotType, ShotSpec> = {
  topspin: { label: 'Topspin', speed: 1, spin: 0.7, netMargin: 0.3, scatter: 0.9 },
  flat: { label: 'Flat', speed: 1.18, spin: 0.1, netMargin: 0.12, scatter: 1.35 },
  slice: { label: 'Slice', speed: 0.84, spin: -0.7, netMargin: 0.22, scatter: 0.85 },
  lob: { label: 'Lob', speed: 0.6, spin: 0.4, netMargin: 2, scatter: 1.1 },
  drop: { label: 'Drop shot', speed: 0.55, spin: -0.9, netMargin: 0.35, scatter: 1.3 },
};

/** Serves: flat is the big first serve, topspin is the safe kick, slice swings wide. */
export const SERVE_SPECS: Record<'flat' | 'topspin' | 'slice', ShotSpec> = {
  flat: { label: 'Flat serve', speed: 1.12, spin: 0.1, netMargin: 0.1, scatter: 1.25 },
  topspin: { label: 'Kick serve', speed: 0.86, spin: 0.9, netMargin: 0.5, scatter: 0.65 },
  slice: { label: 'Slice serve', speed: 0.95, spin: -0.5, netMargin: 0.25, scatter: 0.9 },
};

// --- The config a match is played under ---------------------------------------

export type MatchConfig = {
  format: MatchFormat;
  surface: Surface;
  /** Per side. Online matches use DEFAULT_ATTRIBUTES for both. */
  attributes: [Attributes, Attributes];
  /**
   * Whether shots carry random error. Off makes every shot land exactly on
   * its aim point, which the solver checks rely on; matches always have it on.
   */
  shotError: boolean;
};

export function defaultConfig(partial: Partial<MatchConfig> = {}): MatchConfig {
  return {
    format: { ...FORMATS.classic.format },
    surface: 'hard',
    attributes: [{ ...DEFAULT_ATTRIBUTES }, { ...DEFAULT_ATTRIBUTES }],
    shotError: true,
    ...partial,
  };
}

function intIn(value: unknown, min: number, max: number, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.max(min, Math.min(max, Math.round(value)))
    : fallback;
}

export function sanitizeFormat(raw: unknown): MatchFormat {
  const base = FORMATS.classic.format;
  if (!raw || typeof raw !== 'object') return { ...base };
  const r = raw as Record<string, unknown>;
  return {
    setsToWin: intIn(r.setsToWin, 1, 3, base.setsToWin),
    gamesPerSet: intIn(r.gamesPerSet, 1, 6, base.gamesPerSet),
    winByTwo: typeof r.winByTwo === 'boolean' ? r.winByTwo : base.winByTwo,
    tiebreak: typeof r.tiebreak === 'boolean' ? r.tiebreak : base.tiebreak,
    tiebreakPoints: intIn(r.tiebreakPoints, 3, 10, base.tiebreakPoints),
    serveRules: typeof r.serveRules === 'boolean' ? r.serveRules : base.serveRules,
  };
}

export function sanitizeConfig(raw: unknown): MatchConfig {
  if (!raw || typeof raw !== 'object') return defaultConfig();
  const r = raw as Record<string, unknown>;
  const attrs = Array.isArray(r.attributes) ? r.attributes : [];
  return {
    format: sanitizeFormat(r.format),
    surface: (SURFACES as readonly unknown[]).includes(r.surface) ? (r.surface as Surface) : 'hard',
    attributes: [sanitizeAttributes(attrs[0]), sanitizeAttributes(attrs[1])],
    shotError: typeof r.shotError === 'boolean' ? r.shotError : true,
  };
}
