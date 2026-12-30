/**
 * Shared vocabulary for the simulation and the network layer.
 *
 * The host runs the only authoritative simulation. The guest sends inputs and
 * renders the snapshots it receives back, so every type here has to survive a
 * JSON round-trip: plain objects and primitives only, no class instances and
 * no THREE.Vector3.
 */

import type { Avatar } from './avatar';
import type { Venue } from './venues';
import type { MatchConfig, ShotType } from './rules';

export type Vec3 = { x: number; y: number; z: number };

/** 0 defends -Z (the host's side), 1 defends +Z (the guest's side). */
export type PlayerSide = 0 | 1;

export type PlayerProfile = {
  name: string;
  /** Main shirt colour; also the player's colour in the HUD and lobby. */
  color: string;
  /** Everything else about how the player looks. See `avatar.ts`. */
  avatar: Avatar;
};

/**
 * One player's intent for a single tick. This is the entire guest -> host
 * message: the guest never moves itself authoritatively, it only asks.
 */
export type PlayerInput = {
  /**
   * Monotonic sequence number, assigned by the client that produced this
   * input. Client-side prediction depends on it: the guest keeps every input
   * it has sent, and when a snapshot arrives saying "I have applied up to
   * seq N", it discards those and replays the rest on top of the authoritative
   * state. Without it the guest cannot tell which of its predictions the host
   * has already accounted for.
   */
  seq: number;
  /** Normalised movement direction on the court plane, -1..1 per axis. */
  moveX: number;
  moveZ: number;
  /** Where on the court this player is aiming, in world coordinates. */
  aimX: number;
  aimZ: number;
  /** Left mouse: fire a shot at the aim point on the next contact. */
  shoot: boolean;
  /** Right mouse held: charge power. 0..1, already normalised by the client. */
  charge: number;
  /**
   * Which shot to play on the next contact (held modifier keys). Optional so
   * older senders still work; anything missing or unknown plays topspin.
   */
  shot?: ShotType;
};

export const EMPTY_INPUT: PlayerInput = {
  seq: 0,
  moveX: 0,
  moveZ: 0,
  aimX: 0,
  aimZ: 0,
  shoot: false,
  charge: 0,
  shot: 'topspin',
};

export type PlayerState = {
  position: Vec3;
  velocity: Vec3;
  /** Seconds remaining before this player may swing again. */
  swingCooldown: number;
  /** Counts up while a swing animation plays, for the renderer. */
  swingTimer: number;
  /** Current charge level, mirrored from input so the guest can draw the bar. */
  charge: number;
  /** Where this player is aiming, so both clients can draw the marker. */
  aim: { x: number; z: number };
  /** 1 = fresh, 0 = exhausted. Low stamina slows the player and costs accuracy. */
  stamina: number;
  /** The shot type currently selected, so the HUD can show it. */
  shot: ShotType;
};

export type BallState = {
  position: Vec3;
  velocity: Vec3;
  /** Who hit the ball last. null before the serve is struck. */
  lastHitBy: PlayerSide | null;
  /**
   * Bounces on the current side since the last strike. Two bounces on the
   * same side ends the point.
   */
  bouncesSinceHit: number;
  /** True once the ball is out of play and we are waiting for the reset. */
  dead: boolean;
  /** -1 (backspin) .. +1 (topspin). Changes flight and bounce; see ballPhysics. */
  spin: number;
  /** True while the ball in flight is a serve that has not bounced yet. */
  isServe: boolean;
  /** The current ball clipped the net cord and carried on. */
  netCord: boolean;
  /** Strikes so far this point, serve included. */
  rallyHits: number;
};

/** Where a ball landed and how it was called; see game/lineCall.ts. */
export type LineCall = {
  x: number;
  z: number;
  out: boolean;
  /** Gap between the ball and the line in metres: above 0 is out, below 0 is in. */
  margin: number;
  line: 'sideline' | 'baseline' | 'service line' | 'centre line';
  serve: boolean;
};

export type RallyPhase =
  /** Waiting for the server to strike; ball is held at the racket. */
  | 'serving'
  /** Ball is live. */
  | 'rally'
  /** Point decided, showing the result before the next serve. */
  | 'point-over'
  /** Match decided. */
  | 'match-over';

/** Why the last point ended, used for the on-screen callout. */
export type PointReason =
  | 'out'
  | 'net'
  | 'double-bounce'
  | 'winner'
  | 'double-fault'
  | null;

/** One side's numbers for the match-stats screen. */
export type SideStats = {
  pointsWon: number;
  aces: number;
  doubleFaults: number;
  firstServes: number;
  firstServesIn: number;
  /** Points won with a ball the opponent could not return. */
  winners: number;
  /** Points lost by hitting out or into the net (serves excluded). */
  errors: number;
  /** Shots struck with near-perfect timing. */
  perfectShots: number;
  longestRally: number;
};

export const EMPTY_STATS: SideStats = {
  pointsWon: 0,
  aces: 0,
  doubleFaults: 0,
  firstServes: 0,
  firstServesIn: 0,
  winners: 0,
  errors: 0,
  perfectShots: 0,
  longestRally: 0,
};

export type MatchState = {
  /**
   * Points in the current game, per side: 0, 1, 2, 3 = love, 15, 30, 40.
   * In a tie-break these are plain tie-break points.
   */
  scores: [number, number];
  /** Games won in the current set, per side. */
  games: [number, number];
  /** Sets won, per side. */
  sets: [number, number];
  /** Games score of every finished set, in order. */
  setScores: [number, number][];
  /** True while the current game is a tie-break. */
  tiebreak: boolean;
  /** Who served the first point of the current tie-break. */
  tiebreakStarter: PlayerSide;
  /** 1 or 2: which serve of the point is next. */
  serveNumber: 1 | 2;
  /** Which side serves the current point. */
  server: PlayerSide;
  phase: RallyPhase;
  reason: PointReason;
  /** Who won the last point, for the callout and the serve rotation. */
  lastPointWinner: PlayerSide | null;
  winner: PlayerSide | null;
  /** Seconds left in the point-over pause. */
  resetTimer: number;
  /**
   * Set during the pause after a fault or a let: the pause ends in a serve
   * without a point having been played.
   */
  replay: 'fault' | 'let' | null;
};

/**
 * The complete authoritative state. The host sends this wholesale; at ~20 Hz
 * with this few fields the bandwidth is trivial and it avoids a whole class of
 * desync bugs that partial deltas invite.
 */
export type GameSnapshot = {
  /** Host simulation tick, so the guest can drop out-of-order packets. */
  tick: number;
  players: [PlayerState, PlayerState];
  ball: BallState;
  match: MatchState;
  /**
   * The last input `seq` the host had consumed from each side when this
   * snapshot was taken. The guest uses its own entry to discard predictions
   * the host has already accounted for, and replays the rest.
   */
  ackedSeq: [number, number];
  /** True while a player is disconnected; the simulation is frozen. */
  paused: boolean;
  /** The rules this match is played under. */
  config: MatchConfig;
  /**
   * Seed for shot error. Kept in the snapshot, never Math.random, so stepping
   * stays deterministic (a replay from a serialised snapshot lands the same).
   */
  rng: number;
  stats: [SideStats, SideStats];
  /** Where the last shot of this point first landed. */
  call: LineCall | null;
  /** The bird's-eye check is being shown, so the pause after the point is longer. */
  review: boolean;
};

/** Events the host emits for one-shot effects (sound, callouts). */
export type GameEvent =
  | {
      type: 'hit';
      side: PlayerSide;
      power: number;
      /** 0..1 timing quality; above PERFECT_QUALITY is a perfect strike. */
      quality?: number;
      shot?: ShotType | 'serve' | 'smash' | 'volley';
    }
  /** A serve missed. `second` is true when it was the second serve (a double fault). */
  | { type: 'fault'; side: PlayerSide; second: boolean }
  /** A serve clipped the net and landed in: replay the serve. */
  | { type: 'let' }
  /** A set was won; `setScore` is that set's final games score. */
  | { type: 'set'; winner: PlayerSide; sets: [number, number]; setScore: [number, number] }
  | { type: 'bounce'; position: Vec3 }
  | { type: 'net' }
  | { type: 'out' }
  /** A point was won. `scores` are the game's points after it; `server` served this game. */
  | { type: 'score'; scores: [number, number]; server: PlayerSide; tiebreak?: boolean }
  /** A game was won; `games` is the games score after it. */
  | { type: 'game'; winner: PlayerSide; games: [number, number] }
  | { type: 'match-over'; winner: PlayerSide };

/**
 * What a connected peer is here to do. A spectator receives snapshots but its
 * inputs are ignored, so an onlooker can never nudge the match.
 */
export type PeerRole = 'player' | 'spectator';

/** Guest -> host. */
export type ClientMessage =
  | { kind: 'input'; input: PlayerInput }
  /**
   * The guest's measured round-trip time. Only the guest can measure it (it
   * sends the pings), but only the host can act on it, since the host is the
   * one that delays its own input to even out the advantage.
   */
  | { kind: 'latency'; rttMs: number }
  | { kind: 'profile'; profile: PlayerProfile; role: PeerRole }
  | { kind: 'rematch' }
  /** The guest's venue vote. */
  | { kind: 'vote'; venue: Venue }
  /** Round-trip probe, echoed back by the host, for the latency estimate. */
  | { kind: 'ping'; sent: number };

/** Host -> guest. */
export type HostMessage =
  | { kind: 'snapshot'; snapshot: GameSnapshot }
  | { kind: 'events'; events: GameEvent[] }
  | { kind: 'profiles'; profiles: [PlayerProfile, PlayerProfile] }
  /** Tells a joiner which side it controls, or that it is only watching. */
  | { kind: 'welcome'; side: PlayerSide; role: PeerRole }
  | { kind: 'start' }
  /** The player seat is taken by someone else; the joiner is turned away. */
  | { kind: 'full' }
  /** Venue vote opens; `seconds` until it closes. */
  | { kind: 'vote-start'; seconds: number }
  /** The votes so far, by side. */
  | { kind: 'votes'; votes: [Venue | null, Venue | null] }
  /** The venue for the match: the vote's result, or sent to a rejoiner. */
  | { kind: 'venue'; venue: Venue }
  | { kind: 'pong'; sent: number };

export type ConnectionStatus =
  | 'idle'
  | 'hosting'
  | 'connecting'
  | 'connected'
  /** Opponent dropped; the match is frozen and waiting for them to rejoin. */
  | 'waiting-for-rejoin'
  | 'error'
  | 'closed';

export type GameMode = 'menu' | 'ai' | 'host' | 'guest' | 'spectator' | 'practice' | 'career';

/** AI opponent strength. */
export type Difficulty = 'easy' | 'medium' | 'hard';

/**
 * Which camera the player is using. Purely a client-side view preference: it
 * never reaches the simulation, so the two players can each pick their own.
 */
export type CameraMode = 'broadcast' | 'third' | 'first';

export const CAMERA_MODES: readonly CameraMode[] = ['broadcast', 'third', 'first'];

export const CAMERA_MODE_LABELS: Record<CameraMode, string> = {
  broadcast: 'Broadcast',
  third: 'Third person',
  first: 'First person',
};
