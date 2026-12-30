/**
 * The computer opponent.
 *
 * An AI controller is just an `InputSource` (see `engine.ts`) with memory, so
 * the host can drop one straight into `remoteInput` and the simulation never
 * learns that a human is not on the other end. All the state lives in a
 * closure; nothing here mutates the snapshot.
 *
 * The central idea is that good tennis is positioning, not reflexes. The
 * controller predicts where the ball will *land*, then where it will be after
 * it bounces, and walks there early. Chasing the ball's current position is
 * what makes a naive bot look drunk: it is always a metre behind and arrives as
 * the ball leaves.
 *
 * Difficulty is expressed as prediction error, reaction delay and how early the
 * AI commits its feet, never as movement speed. The numbers are stark: crossing
 * the whole court takes about 0.7s while shots land about 1.75s apart, so a
 * "slow" player still strolls to the right spot in time and plays exactly as
 * well. Only being wrong about *where* to go, being late to decide, or having
 * stopped adjusting before the ball arrives actually costs points.
 *
 * One constraint from the rules shapes all of this: `clampAim` pulls every aim
 * point back inside the lines before launching, so the AI cannot lose a point
 * by aiming out. Unforced errors do not exist here, which means a rally only
 * ends when somebody genuinely fails to reach the ball, and the error knobs
 * have to be large enough to consume the racket's 2.1m reach to have any effect
 * at all.
 *
 * Randomness comes from a seeded mulberry32 generator kept in the closure
 * rather than `Math.random()`. The AI only ever runs on the host so global
 * randomness would not break network determinism, but a seed taken from the
 * match means a misbehaving bot replays identically while debugging, which is
 * worth the fifteen lines.
 */

import { COURT, PHYSICS, PLAYER, TICK } from './constants';
import { bounceFor, gravityFor, SPIN_AFTER_BOUNCE } from './ballPhysics';
import { callRally } from './lineCall';
import { IDEAL_CONTACT, serviceBoxHalf } from './simulation';
import type { ShotType } from './rules';
import type { Difficulty, GameSnapshot, PlayerInput, PlayerSide } from './types';

/**
 * How an AI likes to play. Difficulty decides how WELL it plays; style decides
 * HOW: what it aims for, how hard it swings and which shots it picks.
 */
export const AI_STYLES = ['all-round', 'power', 'defender', 'strategist', 'serve-volley'] as const;
export type AiStyle = (typeof AI_STYLES)[number];

type StyleTuning = {
  /** Multiplies the chance of charging a shot. */
  chargeBias: number;
  /** Added to aim aggression (how close to the lines it goes). */
  aggressionBias: number;
  /** Chance per shot of picking something other than topspin. */
  variety: number;
  /** Relative weights of the non-topspin shots. */
  mix: Partial<Record<ShotType, number>>;
  /** Chance of following its serve to the net. */
  netRush: number;
  /** Chance of going for a big flat first serve. */
  bigServe: number;
};

const STYLE_TUNING: Record<AiStyle, StyleTuning> = {
  'all-round': { chargeBias: 1, aggressionBias: 0, variety: 0.22, mix: { slice: 2, flat: 2, lob: 1, drop: 1 }, netRush: 0.05, bigServe: 0.5 },
  power: { chargeBias: 1.5, aggressionBias: 0.1, variety: 0.25, mix: { flat: 5, slice: 1 }, netRush: 0.05, bigServe: 0.85 },
  defender: { chargeBias: 0.55, aggressionBias: -0.15, variety: 0.3, mix: { slice: 3, lob: 3 }, netRush: 0, bigServe: 0.25 },
  strategist: { chargeBias: 0.9, aggressionBias: 0.05, variety: 0.45, mix: { slice: 2, drop: 3, lob: 2, flat: 1 }, netRush: 0.1, bigServe: 0.5 },
  'serve-volley': { chargeBias: 1.2, aggressionBias: 0.05, variety: 0.2, mix: { slice: 3, flat: 2 }, netRush: 0.75, bigServe: 0.8 },
};

/**
 * mulberry32: tiny, fast, good enough statistically for jitter and coin flips.
 * Returns values in [0, 1).
 */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Tuning = {
  /** Seconds before the controller reacts to a new incoming shot. */
  reactionDelay: number;
  /** How often the target is refreshed while tracking, in seconds. */
  retargetInterval: number;
  /** Metres of lateral error injected into the predicted intercept. */
  predictionError: number;
  /** 0 = aims down the middle, 1 = aims at the corner. */
  aimAggression: number;
  /** Probability that any given shot is charged at all. */
  chargeChance: number;
  /** Ceiling on the charge when it does charge. */
  chargeMax: number;
  /** Metres of random noise added to the aim point. */
  aimJitter: number;
  /**
   * How far outside the lines a ball must be predicted to land before this AI
   * will let it go. A large margin means it only leaves the obvious ones and
   * plays balls that were already out, gifting points back.
   */
  outMargin: number;
  /**
   * Chance per shot of leaving the recovery a beat late, so a well-placed reply
   * catches this AI out of position. Models watching your own shot instead of
   * splitting back to the middle.
   */
  lazyRecoveryChance: number;
  /**
   * Seconds before the ball arrives at which this AI stops adjusting its feet
   * and commits to wherever it is standing.
   *
   * This is what turns prediction error into missed balls. Without it the AI
   * keeps re-solving every fraction of a second right up to contact, so even a
   * large error is corrected in the final moments and it reaches everything:
   * there is far more time between shots (about 1.75s) than it takes to cross
   * the court (about 0.7s), so late correction is always enough. Freezing the
   * target early means a bad read actually costs the point.
   */
  commitWindow: number;
  /**
   * How precisely this AI times a deliberate groundstroke: the spread, in
   * metres, of the contact distance it clicks at. Negative = never clicks and
   * relies on the auto-swing.
   */
  timingSpread: number;
};

const TUNING: Record<Difficulty, Tuning> = {
  easy: {
    reactionDelay: 0.65,
    retargetInterval: 0.45,
    predictionError: 1.9,
    aimAggression: 0.15,
    chargeChance: 0.06,
    chargeMax: 0.3,
    aimJitter: 1.5,
    outMargin: 1.4,
    lazyRecoveryChance: 0.45,
    commitWindow: 0.75,
    timingSpread: -1,
  },
  medium: {
    reactionDelay: 0.3,
    retargetInterval: 0.25,
    predictionError: 1.55,
    aimAggression: 0.72,
    chargeChance: 0.5,
    chargeMax: 0.75,
    aimJitter: 0.95,
    outMargin: 0.5,
    lazyRecoveryChance: 0.18,
    commitWindow: 0.42,
    timingSpread: 0.45,
  },
  hard: {
    reactionDelay: 0.07,
    retargetInterval: 0.1,
    predictionError: 0.62,
    aimAggression: 0.95,
    chargeChance: 0.75,
    chargeMax: 1,
    aimJitter: 0.22,
    outMargin: 0.12,
    lazyRecoveryChance: 0.05,
    commitWindow: 0.12,
    timingSpread: 0.14,
  },
};

/** Side 0 defends -Z; side 1 defends +Z. Mirrors `simulation.ts`. */
const defendDir = (side: PlayerSide): number => (side === 0 ? -1 : 1);
const attackDir = (side: PlayerSide): number => (side === 0 ? 1 : -1);

const clamp = (value: number, min: number, max: number): number =>
  value < min ? min : value > max ? max : value;

/** Replaces NaN/Infinity with a fallback, so a degenerate solve cannot escape. */
const finite = (value: number, fallback: number): number =>
  Number.isFinite(value) ? value : fallback;

/**
 * Time until a projectile starting at `y` with vertical speed `vy` reaches
 * `targetY`, or null when it never gets there. Positive root of
 * y + vy*t + 0.5*g*t^2 = targetY.
 */
function timeToHeight(y: number, vy: number, targetY: number, gravity: number = PHYSICS.gravity): number | null {
  const a = 0.5 * gravity;
  const c = y - targetY;
  const discriminant = vy * vy - 4 * a * c;
  if (discriminant < 0) return null;
  const root = Math.sqrt(discriminant);
  // Two roots; take the later one, which is the descent through targetY.
  const t1 = (-vy + root) / (2 * a);
  const t2 = (-vy - root) / (2 * a);
  const t = Math.max(t1, t2);
  return t > 0 && Number.isFinite(t) ? t : null;
}

/**
 * Horizontal distance travelled in `t` seconds at launch speed `v0` under the
 * simulation's exponential drag. `stepBall` multiplies velocity by
 * (1 - drag*dt) each tick, which integrates to v0 * exp(-drag * t), so the
 * distance covered is v0 * (1 - exp(-drag*t)) / drag.
 */
function dragDistance(v0: number, t: number): number {
  const k = PHYSICS.airDrag;
  if (k <= 0) return v0 * t;
  return (v0 * (1 - Math.exp(-k * t))) / k;
}

/** Velocity remaining after `t` seconds of the same drag. */
const dragVelocity = (v0: number, t: number): number =>
  v0 * Math.exp(-PHYSICS.airDrag * t);

type Intercept = {
  x: number;
  z: number;
  /** Seconds from now until the AI should be standing there. */
  time: number;
  /**
   * Where the ball is predicted to bounce for the first time, which is the
   * point the line call judges. Null when it has already bounced.
   */
  landing: { x: number; z: number } | null;
};

/**
 * Where to stand to play the incoming ball.
 *
 * Two stages, because the auto-swing in `simulation.ts` only fires once
 * `bouncesSinceHit >= 1` and the ball is below `autoSwingHeight`: standing on
 * the first landing spot is too early, the ball is still overhead there on the
 * way down and then kicks away. So we solve the bounce, then follow the ball
 * back down through comfortable racket height and meet it there.
 */
function predictIntercept(snapshot: GameSnapshot, side: PlayerSide): Intercept | null {
  const ball = snapshot.ball;
  const ground = PHYSICS.ballRadius;

  let x = ball.position.x;
  let y = ball.position.y;
  let z = ball.position.z;
  let vx = ball.velocity.x;
  let vy = ball.velocity.y;
  let vz = ball.velocity.z;
  let spin = ball.spin ?? 0;
  const surface = snapshot.config?.surface ?? 'hard';
  let elapsed = 0;

  // If the ball has not bounced yet, fly it to the ground and bounce it. Two
  // bounces is the most that can ever matter: a second one ends the point.
  let landing: { x: number; z: number } | null = null;
  if (ball.bouncesSinceHit < 1) {
    const g = gravityFor(spin);
    const t = timeToHeight(y, vy, ground, g);
    if (t === null) return null;

    x += dragDistance(vx, t);
    z += dragDistance(vz, t);
    landing = { x, z };
    const bounce = bounceFor(surface, spin);
    vx = dragVelocity(vx, t) * bounce.friction;
    vz = dragVelocity(vz, t) * bounce.friction;
    vy = Math.abs(vy + g * t) * bounce.restitution;
    spin *= SPIN_AFTER_BOUNCE;
    y = ground;
    elapsed += t;
  }

  /*
   * Search the arc after the bounce for the best place to meet it. Surfaces
   * make a single rule fail: on clay the ball kicks high and comes down
   * metres behind the baseline, on grass it may never rise to racket height at
   * all. So sample the flight up to the second bounce and score each point:
   * near waist height is best, and so is staying close to the baseline
   * (retreating far behind it gives the opponent the whole court).
   */
  const g = gravityFor(spin);
  const step = 0.02;
  const baseline = COURT.halfLength;
  let best: { x: number; z: number; t: number; score: number } | null = null;
  let peak: { x: number; z: number; t: number; y: number } = { x, z, t: 0, y };
  for (let t = step; t < 2.5; t += step) {
    const py = y + vy * t + 0.5 * g * t * t;
    if (py < ground) break; // second bounce: too late
    const px = x + dragDistance(vx, t);
    const pz = z + dragDistance(vz, t);
    if (py > peak.y) peak = { x: px, z: pz, t, y: py };
    if (py > PLAYER.autoSwingHeight || py < 0.3) continue;
    const depth = defendDir(side) * pz;
    const tooDeep = Math.max(0, depth - (baseline - 0.3));
    const score = Math.abs(py - 1.0) + 0.55 * tooDeep;
    if (best === null || score < best.score) best = { x: px, z: pz, t, score };
  }
  const pick = best ?? peak;
  const fx = pick.x;
  const fz = pick.z;
  const time = elapsed + pick.t;

  if (!Number.isFinite(fx) || !Number.isFinite(fz) || !Number.isFinite(time)) return null;
  return { x: fx, z: fz, time, landing };
}

/** Standing spot when there is nothing to chase: centred, just off the baseline. */
function readyPosition(side: PlayerSide): { x: number; z: number } {
  return { x: 0, z: defendDir(side) * (COURT.halfLength - 1.4) };
}

/**
 * Is this ball the AI's problem? Only when it is live and heading into the half
 * this side defends. Anything else means recover, not chase.
 */
function ballIsIncoming(snapshot: GameSnapshot, side: PlayerSide): boolean {
  const ball = snapshot.ball;
  if (ball.dead) return false;
  if (snapshot.match.phase !== 'rally') return false;
  // You cannot play your own shot back, so while the ball is still ours it is
  // the opponent's turn and we should be recovering.
  if (ball.lastHitBy === side) return false;
  // Travelling toward our baseline, or already sitting on our side.
  const approaching = defendDir(side) * ball.velocity.z > 0;
  const onOurSide = defendDir(side) * ball.position.z > 0;
  return approaching || onOurSide;
}

export function createAi(
  difficulty: Difficulty,
  side: PlayerSide,
  style: AiStyle = 'all-round',
): {
  (snapshot: GameSnapshot, side: PlayerSide): PlayerInput;
  reset(): void;
} {
  const base = TUNING[difficulty];
  const styleTuning = STYLE_TUNING[style] ?? STYLE_TUNING['all-round'];
  const tuning: Tuning = {
    ...base,
    chargeChance: Math.min(0.95, base.chargeChance * styleTuning.chargeBias),
    aimAggression: clamp(base.aimAggression + styleTuning.aggressionBias, 0, 1),
  };

  // Seed from the difficulty and side so two AIs of the same difficulty do not
  // roll identical shots in lockstep. The match's own seed is mixed in on the
  // first tick (see `seeded`), so each match stays reproducible.
  // `difficulty.length` alone is a poor mixer ("easy" and "hard" are both 4),
  // so hash the characters.
  let difficultyHash = 0x811c9dc5;
  const seedText = difficulty + style;
  for (let i = 0; i < seedText.length; i++) {
    difficultyHash = Math.imul(difficultyHash ^ seedText.charCodeAt(i), 0x01000193);
  }
  const seedBase = (0x9e3779b9 ^ Math.imul(side + 1, 0x85ebca6b) ^ difficultyHash) >>> 0;
  let random = mulberry32(seedBase);
  /**
   * Whether the match's seed has been mixed in yet. Without it every match
   * opened with the very same misreads, so a bot that happened to drift to one
   * side on its first few balls neglected the other side in every match.
   */
  let seeded = false;

  let seq = 0;
  /** Where we are currently walking to, in world coordinates. */
  let targetX = 0;
  let targetZ = 0;
  /** Aim point, refreshed with the target so the shot is not re-rolled per tick. */
  let aimX = 0;
  let aimZ = 0;
  /** Seconds since the opponent last struck; drives the reaction delay. */
  let sinceShot = Number.POSITIVE_INFINITY;
  /** Seconds since the target was last refreshed. */
  let sinceRetarget = Number.POSITIVE_INFINITY;
  /** Charge decided once per shot rather than re-rolled every tick. */
  let plannedCharge = 0;
  /** Detects a new incoming shot: `lastHitBy` flipping to the opponent. */
  let lastSeenHitter: PlayerSide | null = null;
  let lastSeenTick = -1;
  /** Serve is committed one tick after the aim is chosen, so the aim lands first. */
  let serveArmed = false;
  /** Whether this shot's recovery is skipped; decided once per incoming ball. */
  let lazyThisShot = false;
  /** Set once the ball is too close to keep adjusting; cleared on the next shot. */
  let committed = false;
  /** Whether this shot has been read at all yet; nobody commits before that. */
  let hasRead = false;
  /** The shot planned for the coming contact. */
  let plannedShot: ShotType = 'topspin';
  /** Following this point's serve to the net. */
  let rushing = false;
  /** Contact distance at which to click for the coming groundstroke. */
  let plannedContact = -1;

  function resetState(controlled: PlayerSide): void {
    const ready = readyPosition(controlled);
    targetX = ready.x;
    targetZ = ready.z;
    aimX = 0;
    aimZ = attackDir(controlled) * (COURT.halfLength - 2.5);
    sinceShot = Number.POSITIVE_INFINITY;
    sinceRetarget = Number.POSITIVE_INFINITY;
    plannedCharge = 0;
    lastSeenHitter = null;
    lastSeenTick = -1;
    serveArmed = false;
    lazyThisShot = false;
    committed = false;
    hasRead = false;
    plannedShot = 'topspin';
    rushing = false;
  }

  resetState(side);

  /** Pick the shot type for the coming reply from the style's mix. */
  function chooseShot(snapshot: GameSnapshot, controlled: PlayerSide): void {
    plannedShot = 'topspin';
    const opponent = snapshot.players[controlled === 0 ? 1 : 0];
    const opponentDepth = defendDir(controlled === 0 ? 1 : 0) * finite(opponent?.position.z ?? 0, COURT.halfLength);
    // A player camped at the net is begging to be lobbed.
    if (opponentDepth < COURT.serviceLine + 0.5 && random() < 0.35 + 0.3 * (styleTuning.mix.lob ?? 0) / 3) {
      plannedShot = 'lob';
      return;
    }
    if (random() >= styleTuning.variety) return;
    const options = Object.entries(styleTuning.mix) as [ShotType, number][];
    // Drop shots only make sense against a player far behind the baseline.
    const usable = options.filter(([shot]) => shot !== 'drop' || opponentDepth > COURT.halfLength - 0.5);
    const total = usable.reduce((sum, [, w]) => sum + w, 0);
    let roll = random() * total;
    for (const [shot, weight] of usable) {
      roll -= weight;
      if (roll <= 0) {
        plannedShot = shot;
        break;
      }
    }
  }

  /**
   * Pick a target in the opponent's half, biased away from where they are
   * standing. Aggression decides how close to the corner we dare go; jitter
   * stops every shot from landing on the same square metre.
   */
  function chooseAim(snapshot: GameSnapshot, controlled: PlayerSide): void {
    const opponent = snapshot.players[controlled === 0 ? 1 : 0];
    const opponentX = finite(opponent?.position.x ?? 0, 0);

    // Hit to the side they are not on. When they are dead centre the sign is
    // arbitrary, so let the PRNG break the tie instead of always going left.
    const away = opponentX > 0.15 ? -1 : opponentX < -0.15 ? 1 : random() < 0.5 ? -1 : 1;
    // Decide the power first, because how hard this ball is struck determines
    // how deep it can safely be aimed (see below).
    plannedCharge =
      random() < tuning.chargeChance ? tuning.chargeMax * (0.6 + 0.4 * random()) : 0;

    // Kept inside the sideline for the same reason as the depth below: a ball
    // landing on the line bounces on out of the playfield and is scored against
    // the striker. "Corner" here means the corner of the safe zone.
    const corner = (COURT.halfWidth - 0.75) * away;
    // Interpolate between the middle and the corner by aggression: easy plays
    // safe through the centre, hard goes for the line.
    const base = corner * tuning.aimAggression;
    const jitter = (random() * 2 - 1) * tuning.aimJitter;

    aimX = clamp(base + jitter, -COURT.halfWidth + 0.6, COURT.halfWidth - 0.6);

    // Depth: mostly deep, occasionally short to move them forward.
    //
    // The ceiling on "deep" is not the baseline. A ball landing near the line
    // is in, but it keeps most of its pace through the bounce
    // (`bounceFriction` is 0.86) and carries on past the playfield's far limit,
    // where `stepBall` scores it against the striker however good the shot was.
    // Harder shots run further after bouncing, so the safe ceiling drops as the
    // charge rises; these numbers come from simulating the bounce-out directly.
    const safeDepth = COURT.halfLength - 1.9 - 2.2 * plannedCharge;
    const short = COURT.serviceLine + 0.6;
    const goShort = random() < 0.18 * tuning.aimAggression;
    let depth = goShort ? short : safeDepth - random() * 1.6;
    if (plannedShot === 'lob') depth = COURT.halfLength - 2.2 - random();
    if (plannedShot === 'drop') depth = 1.9 + random() * 1.2;

    aimZ = attackDir(controlled) * depth;
  }

  /** Refresh the standing target from a fresh ballistic solve. */
  function retarget(snapshot: GameSnapshot, controlled: PlayerSide): void {
    const intercept = predictIntercept(snapshot, controlled);
    const ready = readyPosition(controlled);

    if (!intercept) {
      targetX = ready.x;
      targetZ = ready.z;
      return;
    }

    // Letting a ball go is a real tennis skill, and skipping it is expensive:
    // only the first bounce is judged, so a ball heading long is a free point,
    // but running it down and returning it hands that point back. The umpire's
    // own rule decides, so a ball that will touch the line is never left. The
    // margin on top makes a weak AI misread the close ones and play balls it
    // should have left; a strong AI trusts a narrower margin.
    if (intercept.landing) {
      if (callRally(intercept.landing.x, intercept.landing.z).margin > tuning.outMargin) {
        // Shadow the ball laterally rather than returning to centre, so a bad
        // read can still be rescued if it drops in after all.
        targetX = clamp(intercept.landing.x, -COURT.halfWidth, COURT.halfWidth);
        targetZ = ready.z;
        return;
      }
    }

    // Once the ball is nearly here, stop fiddling with the feet and play
    // whatever position we are in. See `commitWindow`: without this the endless
    // re-solves wash out the prediction error entirely and the AI is perfect.
    //
    // The first read always counts, however late. A hard shot arrives sooner
    // than a slow AI's reaction plus its commit window, and committing with no
    // read left it rooted to the spot while the ball went past.
    const hurried = intercept.time <= tuning.commitWindow;
    if (hurried) {
      committed = true;
      if (hasRead) return;
    }
    hasRead = true;

    // Prediction error is the difficulty knob that actually bites. Scale it up
    // slightly when the ball is still far out, so a weak AI commits early to a
    // wrong spot and has to scramble, exactly like a real misread.
    const uncertainty = 1 + clamp(intercept.time, 0, 1.5) * 0.4;
    const errorX = (random() * 2 - 1) * tuning.predictionError * uncertainty;
    const errorZ = (random() * 2 - 1) * tuning.predictionError * 0.6 * uncertainty;

    const limitX = COURT.halfWidth + COURT.runoffX;

    targetX = clamp(finite(intercept.x + errorX, ready.x), -limitX, limitX);
    if (hurried) {
      // Caught out by pace: it runs the right way but pulls up short, by more
      // the earlier this AI stops adjusting. That is what a hard shot wins.
      const from = finite(snapshot.players[controlled].position.x, 0);
      targetX = from + (finite(intercept.x, ready.x) - from) * (1 - tuning.commitWindow * random());
    }

    // Stand a little behind the ball rather than on top of it: `canReachBall`
    // refuses anything more than `netReach` in front of the player, so being
    // short of the bounce is a whiff while being deep of it still connects.
    const depth = defendDir(controlled) * finite(intercept.z + errorZ, ready.z) + 0.45;

    // Cap the retreat well short of the back fence. A deep ball keeps climbing
    // away after the bounce, so the point where it next falls to racket height
    // can be metres behind the baseline; chasing that point literally backs the
    // AI into the fence, from where it still returns everything and no rally
    // can ever end. Refusing to retreat past here means a genuinely deep ball
    // has to be taken early or not at all, which is what makes depth a weapon.
    const maxRetreat = COURT.halfLength + 1.2;
    const clampedDepth = clamp(depth, PLAYER.netKeepout, maxRetreat);
    targetZ = defendDir(controlled) * clampedDepth;
  }

  function controller(snapshot: GameSnapshot, controlledSide: PlayerSide): PlayerInput {
    seq += 1;

    // Defend against a malformed or half-initialised snapshot; the engine polls
    // input every tick including during teardown, and a throw here would kill
    // the whole game loop.
    const controlled: PlayerSide = controlledSide === 1 ? 1 : 0;
    const self = snapshot?.players?.[controlled];
    const ball = snapshot?.ball;
    const match = snapshot?.match;
    if (!self || !ball || !match) {
      return { seq, moveX: 0, moveZ: 0, aimX: 0, aimZ: 0, shoot: false, charge: 0 };
    }

    // The engine ticks at a fixed rate, so counting ticks is a sound clock and
    // avoids depending on wall time (which would make the AI react faster on a
    // faster machine).
    if (match.phase === 'rally' || match.phase === 'serving') {
      sinceShot += TICK;
      sinceRetarget += TICK;
    }

    // A tick going backwards means the match restarted underneath us.
    if (snapshot.tick < lastSeenTick) resetState(controlled);
    lastSeenTick = snapshot.tick;

    if (!seeded) {
      random = mulberry32((seedBase ^ Math.imul(finite(snapshot.rng, 0) + 1, 0x9e3779b1)) >>> 0);
      seeded = true;
    }

    const ready = readyPosition(controlled);

    // --- Between points -------------------------------------------------
    if (match.phase === 'point-over' || match.phase === 'match-over') {
      lastSeenHitter = null;
      serveArmed = false;
      rushing = false;
      targetX = ready.x;
      targetZ = ready.z;
      return {
        seq,
        ...moveToward(self.position.x, self.position.z, targetX, targetZ),
        aimX,
        aimZ,
        shoot: false,
        charge: 0,
      };
    }

    // --- Serving --------------------------------------------------------
    if (match.phase === 'serving') {
      lastSeenHitter = null;
      sinceShot = 0;
      sinceRetarget = Number.POSITIVE_INFINITY;

      if (match.server !== controlled) {
        // Receiving: wait behind the baseline, shaded toward the service box
        // the serve has to land in.
        serveArmed = false;
        targetX = serviceBoxHalf(snapshot) * 1.6;
        targetZ = defendDir(controlled) * (COURT.halfLength - 0.4);
        return {
          seq,
          ...moveToward(self.position.x, self.position.z, targetX, targetZ),
          aimX,
          aimZ,
          shoot: false,
          charge: 0,
        };
      }

      // Serving: pick a target once, stand still, then strike. Choosing the aim
      // a tick before shooting matters because `serve` reads the aim off the
      // very input that carries `shoot`, and holding position avoids serving
      // while drifting sideways.
      if (!serveArmed) {
        chooseServe(snapshot, controlled);
        serveArmed = true;
        return {
          seq,
          moveX: 0,
          moveZ: 0,
          aimX,
          aimZ,
          shoot: false,
          charge: plannedCharge,
          shot: plannedShot,
        };
      }

      serveArmed = false;
      rushing = random() < styleTuning.netRush;
      return {
        seq,
        moveX: 0,
        moveZ: 0,
        aimX,
        aimZ,
        shoot: true,
        charge: plannedCharge,
        shot: plannedShot,
      };
    }

    // --- Rally ----------------------------------------------------------
    serveArmed = false;

    // Detect the opponent striking: that is the instant the reaction clock
    // starts, and the moment to plan the reply.
    if (ball.lastHitBy !== lastSeenHitter) {
      lastSeenHitter = ball.lastHitBy;
      if (ball.lastHitBy !== null && ball.lastHitBy !== controlled) {
        sinceShot = 0;
        sinceRetarget = Number.POSITIVE_INFINITY;
        chooseShot(snapshot, controlled);
        chooseAim(snapshot, controlled);
        plannedContact =
          tuning.timingSpread < 0 ? -1 : IDEAL_CONTACT + 0.15 + (random() * 2 - 1) * tuning.timingSpread;
        // Decide up front whether this reply gets a proper recovery, so the
        // choice holds for the whole shot instead of flickering per tick.
        lazyThisShot = random() < tuning.lazyRecoveryChance;
        committed = false;
        hasRead = false;
      }
    }

    const incoming = ballIsIncoming(snapshot, controlled);

    if (!incoming) {
      // Our shot is on its way over, or the ball is dead: recover to the middle
      // of the likely replies rather than admiring the shot. A lazy recovery
      // skips the split back to centre, which is what leaves a weak AI wrong
      // footed by a decent reply.
      if (rushing && ball.rallyHits <= 2) {
        // Serve-and-volley: close in behind the serve.
        targetX = clamp(finite(ball.position.x, 0) * 0.4, -2, 2);
        targetZ = defendDir(controlled) * (COURT.serviceLine - 1.2);
      } else if (!lazyThisShot) {
        targetX = ready.x;
        targetZ = ready.z;
      }
    } else if (
      !committed &&
      sinceShot >= tuning.reactionDelay &&
      sinceRetarget >= tuning.retargetInterval
    ) {
      // This is the entire difficulty mechanism: *when* the stored target is
      // refreshed, and how wrong it is. Movement speed is untouched, because at
      // these court dimensions even a sluggish player arrives in time.
      retarget(snapshot, controlled);
      sinceRetarget = 0;
    }

    const move = moveToward(self.position.x, self.position.z, targetX, targetZ);

    // The simulation auto-swings for us once the ball has bounced and is at a
    // comfortable height, so clicking is only worth it for a deliberate volley:
    // ball still in the air, in reach, and we wanted power anyway. Easy almost
    // never does this because `chargeChance` keeps `plannedCharge` at zero.
    const wantsVolley =
      incoming &&
      (plannedCharge > 0 || rushing) &&
      ball.bouncesSinceHit === 0 &&
      self.swingCooldown <= 0 &&
      withinReach(self.position.x, self.position.z, ball.position, controlled);

    // A deliberate groundstroke, clicked when the ball reaches the distance
    // this AI's timing picked. A poor timer clicks early (at a stretch) or
    // leaves it to the auto-swing.
    const distance = Math.hypot(ball.position.x - self.position.x, ball.position.z - self.position.z);
    const wantsStrike =
      incoming &&
      plannedContact > 0 &&
      ball.bouncesSinceHit >= 1 &&
      ball.position.y <= PLAYER.autoSwingHeight &&
      self.swingCooldown <= 0 &&
      distance <= plannedContact &&
      withinReach(self.position.x, self.position.z, ball.position, controlled);

    return {
      seq,
      moveX: move.moveX,
      moveZ: move.moveZ,
      aimX: finite(aimX, 0),
      aimZ: finite(aimZ, attackDir(controlled) * COURT.serviceLine),
      shoot: wantsVolley || wantsStrike,
      charge: clamp(finite(plannedCharge, 0), 0, 1),
      shot: plannedShot,
    };
  }

  /**
   * Plan a serve. The box is fixed by the rules; difficulty decides how close
   * to its lines the AI dares aim, style how often it goes for a big first
   * serve. Second serves are always safe kicks, since a double fault is a gift.
   */
  function chooseServe(snapshot: GameSnapshot, controlled: PlayerSide): void {
    const boxHalf = serviceBoxHalf(snapshot);
    const second = snapshot.match.serveNumber === 2;
    const dir = attackDir(controlled);
    if (boxHalf === 0) {
      // No serve rules: anywhere deep in the court.
      chooseAim(snapshot, controlled);
      aimX = clamp(aimX * 0.8, -COURT.halfWidth + 0.8, COURT.halfWidth - 0.8);
      aimZ = dir * (COURT.serviceLine + 1.2 + random() * 2.0);
      plannedShot = 'topspin';
      return;
    }
    const margin = second ? 1.1 : 1.1 - 0.7 * tuning.aimAggression;
    const wide = random() < 0.5;
    const along = wide ? COURT.halfWidth - margin : 0.3 + margin;
    aimX = boxHalf * clamp(along + (random() * 2 - 1) * 0.3, 0.6, COURT.halfWidth - 0.5);
    aimZ = dir * clamp(COURT.serviceLine - margin * 0.9 - random() * 0.6, 3, COURT.serviceLine - 0.4);
    if (second) {
      plannedShot = 'topspin';
      plannedCharge = 0.25 * tuning.chargeMax;
    } else if (random() < styleTuning.bigServe * (0.4 + tuning.aimAggression)) {
      plannedShot = 'flat';
      plannedCharge = tuning.chargeMax * (0.55 + 0.45 * random());
    } else {
      plannedShot = random() < 0.5 ? 'slice' : 'topspin';
      plannedCharge = tuning.chargeMax * (0.3 + 0.4 * random());
    }
  }

  controller.reset = (): void => {
    resetState(side);
    seq = 0;
    // Rewind the PRNG too, so a restarted match replays identically.
    random = mulberry32(seedBase);
    seeded = false;
  };

  return controller;
}

/**
 * Unit-ish movement vector toward a point, easing off inside a small deadzone.
 *
 * The deadzone stops the classic jitter where a player overshoots by a few
 * centimetres and oscillates around the target forever.
 */
function moveToward(
  fromX: number,
  fromZ: number,
  toX: number,
  toZ: number,
): { moveX: number; moveZ: number } {
  const dx = finite(toX - fromX, 0);
  const dz = finite(toZ - fromZ, 0);
  const distance = Math.hypot(dx, dz);
  if (!Number.isFinite(distance) || distance < 0.08) return { moveX: 0, moveZ: 0 };

  // Ease into the last half-metre so the approach settles instead of skidding
  // past; beyond that, run flat out.
  const scale = Math.min(1, distance / 0.5) / distance;
  return { moveX: clamp(dx * scale, -1, 1), moveZ: clamp(dz * scale, -1, 1) };
}

/** Cheap mirror of the simulation's reach test, used only to decide on volleys. */
function withinReach(
  playerX: number,
  playerZ: number,
  ballPosition: { x: number; y: number; z: number },
  side: PlayerSide,
): boolean {
  if (ballPosition.y > PLAYER.maxHitHeight) return false;
  if (defendDir(side) * ballPosition.z < 0) return false;
  // Do not swing at something in front of us that the racket cannot reach.
  if (defendDir(side) * ballPosition.z < defendDir(side) * playerZ - PLAYER.netReach) return false;
  // Slightly tighter than the real test, so a click is never wasted on a ball
  // hovering right at the edge of the dome.
  return Math.hypot(ballPosition.x - playerX, ballPosition.z - playerZ) <= PLAYER.reach * 0.8;
}
