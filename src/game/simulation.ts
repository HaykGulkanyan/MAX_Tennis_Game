/**
 * The authoritative tennis simulation.
 *
 * Deliberately free of React and THREE so the rules live in one testable place.
 * Only the host ever calls `step`; the guest renders the snapshots it produces.
 *
 * Everything that varies per match (surface, format, attributes) comes from
 * `snapshot.config`, and the only randomness (shot error) comes from
 * `snapshot.rng`, so stepping stays deterministic: replaying the same inputs
 * from a serialised snapshot lands on exactly the same state, which the
 * guest's prediction depends on.
 */

import { COURT, MATCH, NET, PHYSICS, PLAYER, SHOT, TICK } from './constants';
import { REVIEW, callRally, callServe, isClose } from './lineCall';
import { bounceFor, gravityFor, SPIN_AFTER_BOUNCE } from './ballPhysics';
import {
  attributeFactor,
  defaultConfig,
  isShotType,
  sanitizeConfig,
  SERVE_SPECS,
  SHOT_SPECS,
  SURFACE_INFO,
} from './rules';
import type { MatchConfig, ShotSpec, ShotType } from './rules';
import {
  normaliseDeuce,
  serveCourt,
  tiebreakDue,
  tiebreakServer,
  wonGame,
  wonSet,
  wonTiebreak,
} from './tennisScore';
import { EMPTY_STATS } from './types';
import type {
  BallState,
  GameEvent,
  GameSnapshot,
  MatchState,
  PlayerInput,
  PlayerSide,
  PlayerState,
  Vec3,
} from './types';

/** Timing quality at or above this is a perfect strike (callout, bonus pace). */
export const PERFECT_QUALITY = 0.86;

const vec = (x = 0, y = 0, z = 0): Vec3 => ({ x, y, z });
const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);
const other = (side: PlayerSide): PlayerSide => (side === 0 ? 1 : 0);

/** Which way this side hits: side 0 defends -Z so it hits toward +Z. */
const attackDir = (side: PlayerSide): number => (side === 0 ? 1 : -1);

/** Sign of the half-court this side defends. */
const defendDir = (side: PlayerSide): number => (side === 0 ? -1 : 1);

/**
 * The world X direction that is on this player's right hand. Side 0 faces +Z,
 * and its camera shows world -X on the right of the screen; side 1 faces -Z
 * and sees +X on the right.
 */
const rightDir = (side: PlayerSide): number => (side === 0 ? -1 : 1);

// --- Randomness --------------------------------------------------------------

/** mulberry32 stepped on the snapshot's own seed. Returns [0, 1). */
function nextRandom(snapshot: GameSnapshot): number {
  const a = (snapshot.rng + 0x6d2b79f5) >>> 0;
  snapshot.rng = a;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** Roughly normal, mean 0, standard deviation 1 (sum of three uniforms). */
function gaussian(snapshot: GameSnapshot): number {
  return (nextRandom(snapshot) + nextRandom(snapshot) + nextRandom(snapshot) - 1.5) / 0.5;
}

// --- Serving geometry ----------------------------------------------------------

function serveRules(snapshot: GameSnapshot): boolean {
  return snapshot.config.format.serveRules;
}

/**
 * Which X half the server stands in for the coming point: their right for the
 * deuce court, their left for the ad court. Zero when serve rules are off.
 */
function serverHalf(snapshot: GameSnapshot): number {
  if (!serveRules(snapshot)) return 0;
  const side = snapshot.match.server;
  const court = serveCourt(snapshot.match.scores);
  return court === 'deuce' ? rightDir(side) : -rightDir(side);
}

/**
 * Where a player stands at the start of a point. The server starts behind the
 * baseline on the correct half; the receiver waits diagonally opposite.
 */
function spawnPosition(snapshot: GameSnapshot, side: PlayerSide): Vec3 {
  const serving = snapshot.match.server === side;
  const half = serverHalf(snapshot);
  if (serving) {
    return vec(half * 1.1, 0, defendDir(side) * (COURT.halfLength + PLAYER.serveStandBack));
  }
  // The serve crosses to the other X half, so the receiver shades that way.
  return vec(-half * 1.6, 0, defendDir(side) * (COURT.halfLength - 1.4));
}

function makePlayer(side: PlayerSide): PlayerState {
  return {
    position: vec(),
    velocity: vec(),
    swingCooldown: 0,
    swingTimer: 0,
    charge: 0,
    aim: { x: 0, z: attackDir(side) * COURT.serviceLine },
    stamina: 1,
    shot: 'topspin',
  };
}

function freshMatch(): MatchState {
  return {
    scores: [0, 0],
    games: [0, 0],
    sets: [0, 0],
    setScores: [],
    tiebreak: false,
    tiebreakStarter: 0,
    serveNumber: 1,
    server: 0,
    phase: 'serving',
    reason: null,
    lastPointWinner: null,
    winner: null,
    resetTimer: 0,
    replay: null,
  };
}

export function createInitialSnapshot(config: MatchConfig = defaultConfig(), seed = 0x2545f491): GameSnapshot {
  const snapshot: GameSnapshot = {
    tick: 0,
    // Side 0 serves first.
    players: [makePlayer(0), makePlayer(1)],
    ball: {
      position: vec(),
      velocity: vec(),
      lastHitBy: null,
      bouncesSinceHit: 0,
      dead: false,
      spin: 0,
      isServe: false,
      netCord: false,
      rallyHits: 0,
    },
    match: freshMatch(),
    ackedSeq: [0, 0],
    paused: false,
    config: sanitizeConfig(config),
    rng: seed >>> 0,
    stats: [{ ...EMPTY_STATS }, { ...EMPTY_STATS }],
    call: null,
    review: false,
  };
  resetForNextPoint(snapshot);
  return snapshot;
}

/** Where the ball sits while the server holds it. */
function serveBallPosition(snapshot: GameSnapshot): Vec3 {
  const server = snapshot.match.server;
  const player = snapshot.players[server];
  return vec(
    player.position.x + 0.5 * attackDir(server),
    1.25,
    player.position.z + 0.35 * attackDir(server),
  );
}

/**
 * Park the ball at the server's racket. While `phase === 'serving'` the ball is
 * carried, so it follows the server until they strike it.
 */
function placeBallForServe(snapshot: GameSnapshot): void {
  const ball = snapshot.ball;
  ball.position = serveBallPosition(snapshot);
  ball.velocity = vec();
  ball.lastHitBy = null;
  ball.bouncesSinceHit = 0;
  ball.dead = false;
  ball.spin = 0;
  ball.isServe = false;
  ball.netCord = false;
  ball.rallyHits = 0;
}

/** Reset both players and the ball for a fresh point (or a replayed serve). */
function resetForNextPoint(snapshot: GameSnapshot): void {
  for (const side of [0, 1] as PlayerSide[]) {
    const player = snapshot.players[side];
    player.position = spawnPosition(snapshot, side);
    player.velocity = vec();
    player.swingCooldown = 0;
  }
  snapshot.match.phase = 'serving';
  snapshot.match.reason = null;
  snapshot.match.replay = null;
  snapshot.call = null;
  snapshot.review = false;
  placeBallForServe(snapshot);
}

export function resetMatch(snapshot: GameSnapshot): void {
  snapshot.match = freshMatch();
  snapshot.stats = [{ ...EMPTY_STATS }, { ...EMPTY_STATS }];
  snapshot.players[0].stamina = 1;
  snapshot.players[1].stamina = 1;
  resetForNextPoint(snapshot);
}

/** Replace the rules (between matches). */
export function setConfig(snapshot: GameSnapshot, config: MatchConfig): void {
  snapshot.config = sanitizeConfig(config);
}

// --- Scoring -------------------------------------------------------------------

/**
 * Show the bird's-eye check in the pause that has just begun. Everyone sees it,
 * online too, because it is the pause itself that gets longer.
 */
export function startReview(snapshot: GameSnapshot): boolean {
  if (!snapshot.call || snapshot.review || snapshot.match.phase !== 'point-over') return false;
  snapshot.review = true;
  snapshot.match.resetTimer = REVIEW.total;
  return true;
}

/** End the check early and get on with the match. */
export function skipReview(snapshot: GameSnapshot): void {
  if (snapshot.review) snapshot.match.resetTimer = Math.min(snapshot.match.resetTimer, 0.15);
}

function reviewIfClose(snapshot: GameSnapshot): void {
  if (snapshot.call && isClose(snapshot.call)) startReview(snapshot);
}

function awardPoint(
  snapshot: GameSnapshot,
  winner: PlayerSide,
  reason: MatchState['reason'],
  events: GameEvent[],
): void {
  const match = snapshot.match;
  // Guard against a point being awarded twice in the same tick, which would
  // otherwise be possible when two end conditions coincide (e.g. a ball that
  // bounces twice on the very tick it leaves the court).
  if (match.phase !== 'rally' && match.phase !== 'serving') return;

  const loser = other(winner);
  const ball = snapshot.ball;
  const stats = snapshot.stats;
  stats[winner].pointsWon += 1;
  const rally = ball.rallyHits;
  for (const s of stats) s.longestRally = Math.max(s.longestRally, rally);
  if (reason === 'double-bounce' || reason === 'winner') {
    stats[winner].winners += 1;
    if (rally === 1 && match.server === winner) stats[winner].aces += 1;
  } else if ((reason === 'out' || reason === 'net') && rally > 1) {
    stats[loser].errors += 1;
  }

  match.scores[winner] += 1;
  match.lastPointWinner = winner;
  match.reason = reason;
  match.serveNumber = 1;
  match.replay = null;
  ball.dead = true;

  const format = snapshot.config.format;
  const wasTiebreak = match.tiebreak;
  const gameWon = wasTiebreak
    ? wonTiebreak(match.scores, winner, format.tiebreakPoints)
    : wonGame(match.scores, winner);
  if (!gameWon && !wasTiebreak) normaliseDeuce(match.scores);
  events.push({
    type: 'score',
    scores: [...match.scores] as [number, number],
    server: match.server,
    tiebreak: wasTiebreak,
  });

  if (!gameWon) {
    // In a tie-break the serve changes every two points.
    if (wasTiebreak) match.server = tiebreakServer(match.scores, match.tiebreakStarter);
    match.phase = 'point-over';
    match.resetTimer = MATCH.pointResetDelay;
    return;
  }

  match.games[winner] += 1;
  match.scores = [0, 0];
  match.tiebreak = false;
  events.push({ type: 'game', winner, games: [...match.games] as [number, number] });

  // A breather between games.
  for (const p of snapshot.players) p.stamina = Math.min(1, p.stamina + 0.08);

  // The player who received first in a tie-break serves the next game;
  // otherwise the serve simply alternates game by game.
  match.server = wasTiebreak ? other(match.tiebreakStarter) : other(match.server);

  if (wasTiebreak || wonSet(match.games, winner, format)) {
    const setScore = [...match.games] as [number, number];
    match.setScores.push(setScore);
    match.sets[winner] += 1;
    match.games = [0, 0];
    events.push({ type: 'set', winner, sets: [...match.sets] as [number, number], setScore });
    if (match.sets[winner] >= format.setsToWin) {
      match.phase = 'match-over';
      match.winner = winner;
      events.push({ type: 'match-over', winner });
      return;
    }
  } else if (tiebreakDue(match.games, format)) {
    match.tiebreak = true;
    match.tiebreakStarter = match.server;
  }

  match.phase = 'point-over';
  match.resetTimer = MATCH.pointResetDelay;
}

/** A serve missed the box (or hit the net). A second miss is a double fault. */
function fault(snapshot: GameSnapshot, events: GameEvent[]): void {
  const match = snapshot.match;
  if (match.phase !== 'rally') return;
  const server = match.server;
  const second = match.serveNumber === 2;
  events.push({ type: 'fault', side: server, second });
  snapshot.ball.dead = true;
  if (second) {
    snapshot.stats[server].doubleFaults += 1;
    awardPoint(snapshot, other(server), 'double-fault', events);
    return;
  }
  match.serveNumber = 2;
  match.phase = 'point-over';
  match.replay = 'fault';
  match.resetTimer = MATCH.replayDelay;
}

/** The serve clipped the net and landed in: play that serve again. */
function letServe(snapshot: GameSnapshot, events: GameEvent[]): void {
  const match = snapshot.match;
  if (match.phase !== 'rally') return;
  events.push({ type: 'let' });
  snapshot.ball.dead = true;
  if (match.serveNumber === 1) snapshot.stats[match.server].firstServes -= 1;
  match.phase = 'point-over';
  match.replay = 'let';
  match.resetTimer = MATCH.replayDelay;
}

// --- Players -------------------------------------------------------------------

/** Clamp a player inside the playfield (court plus runoff, own half only). */
function clampToOwnHalf(position: Vec3, side: PlayerSide): void {
  const limitX = COURT.halfWidth + COURT.runoffX;
  const maxZ = COURT.halfLength + COURT.runoffZ;
  position.x = clamp(position.x, -limitX, limitX);

  // Players may serve-and-volley but cannot stand on top of the net, which
  // would otherwise be a dominant (and silly) camping strategy.
  if (side === 0) {
    position.z = clamp(position.z, -maxZ, -PLAYER.netKeepout);
  } else {
    position.z = clamp(position.z, PLAYER.netKeepout, maxZ);
  }
}

/**
 * The serving rule: until the serve is struck, the server may not step over
 * their baseline into the court (a foot fault in real tennis), and must stay
 * between the centre mark and the sideline on the correct half. Applied in
 * both `step` and `predictPlayer`, or a guest's predicted server would walk
 * in and then snap back.
 */
function keepServerInPlace(snapshot: GameSnapshot, side: PlayerSide): void {
  if (snapshot.match.phase !== 'serving' || snapshot.match.server !== side) return;
  const player = snapshot.players[side];
  // Distance from the net toward this player's own end; must stay >= baseline.
  const depth = defendDir(side) * player.position.z;
  if (depth < COURT.halfLength) {
    player.position.z = defendDir(side) * COURT.halfLength;
    // Kill the velocity into the line, so they do not keep pushing against it
    // and lurch forward the instant the serve is hit.
    if (defendDir(side) * player.velocity.z < 0) player.velocity.z = 0;
  }
  const half = serverHalf(snapshot);
  if (half !== 0) {
    const along = clamp(half * player.position.x, 0.3, COURT.halfWidth - 0.2);
    player.position.x = half * along;
  }
}

function shotOf(input: PlayerInput): ShotType {
  return isShotType(input.shot) ? input.shot : 'topspin';
}

function stepPlayer(snapshot: GameSnapshot, side: PlayerSide, input: PlayerInput, dt: number): void {
  const player = snapshot.players[side];
  const attrs = snapshot.config.attributes[side];
  const surface = SURFACE_INFO[snapshot.config.surface] ?? SURFACE_INFO.hard;

  // Normalise so diagonals are not faster than the axes. Non-finite input
  // (a malformed packet) counts as standing still.
  let dx = Number.isFinite(input.moveX) ? input.moveX : 0;
  let dz = Number.isFinite(input.moveZ) ? input.moveZ : 0;
  const magnitude = Math.hypot(dx, dz);
  if (magnitude > 1) {
    dx /= magnitude;
    dz /= magnitude;
  }

  // Speed attribute and tiredness both shape the top speed.
  const topSpeed =
    PLAYER.moveSpeed * (1 + 0.12 * attributeFactor(attrs.speed)) * (0.85 + 0.15 * player.stamina);
  const targetVx = dx * topSpeed;
  const targetVz = dz * topSpeed;
  // Exponential approach to the target velocity: smooth to watch, and framerate
  // independent in a way that a plain lerp is not. Clay is slippery.
  const blend = 1 - Math.exp(-PLAYER.acceleration * surface.grip * dt);
  player.velocity.x += (targetVx - player.velocity.x) * blend;
  player.velocity.z += (targetVz - player.velocity.z) * blend;

  player.position.x += player.velocity.x * dt;
  player.position.z += player.velocity.z * dt;
  clampToOwnHalf(player.position, side);

  // Running during a rally tires you; any pause recovers.
  if (snapshot.match.phase === 'rally') {
    const effort = Math.hypot(player.velocity.x, player.velocity.z) / PLAYER.moveSpeed;
    const drain = effort * effort * 0.028 * (1 - 0.45 * attributeFactor(attrs.stamina));
    player.stamina = Math.max(0, player.stamina - drain * dt);
  } else {
    player.stamina = Math.min(1, player.stamina + 0.05 * dt);
  }

  player.charge = clamp(Number.isFinite(input.charge) ? input.charge : 0, 0, 1);
  player.aim = {
    x: Number.isFinite(input.aimX) ? input.aimX : 0,
    z: Number.isFinite(input.aimZ) ? input.aimZ : 0,
  };
  player.shot = shotOf(input);

  if (player.swingCooldown > 0) player.swingCooldown -= dt;
  if (player.swingTimer > 0) player.swingTimer -= dt;
}

// --- Ball flight ---------------------------------------------------------------

/**
 * Launch the ball from `from` so that it lands on (targetX, targetZ).
 *
 * We solve the arc rather than guessing a lift: horizontal speed sets the
 * flight time, and the vertical velocity is whatever makes the ball arrive at
 * ground level exactly on target. That keeps aiming honest — where you point
 * is where it lands — which matters because the player chooses the target.
 *
 * `speed` therefore controls *how hard and flat* the shot is, not how far it
 * goes: a faster shot has a shorter flight time and a flatter arc. `gravity`
 * is the spin-adjusted gravity the ball will actually fly under, and
 * `netMargin` how far above the tape it must pass.
 */
function launchBall(
  ball: BallState,
  from: Vec3,
  targetX: number,
  targetZ: number,
  speed: number,
  gravity: number,
  netMargin: number,
): void {
  const dx = targetX - from.x;
  const dz = targetZ - from.z;
  const distance = Math.max(0.5, Math.hypot(dx, dz));

  // Horizontal speed decays as v0 * exp(-drag * t), so over a flight of time t
  // the ball only covers v0 * (1 - exp(-drag*t)) / drag. Invert that to get the
  // launch speed that actually carries the ball the full distance, instead of
  // falling short as a naive distance/speed would.
  const k = PHYSICS.airDrag;
  const nominalTime = distance / speed;
  const reach = (1 - Math.exp(-k * nominalTime)) / k;
  const horizontalSpeed = reach > 0 ? Math.min(distance / reach, speed * 1.6) : speed;
  let flightTime = nominalTime;

  ball.velocity.x = (dx / distance) * horizontalSpeed;
  ball.velocity.z = (dz / distance) * horizontalSpeed;

  // Solve y: from.y + vy*t + 0.5*g*t^2 = ground  =>  vy = (ground - from.y - 0.5*g*t^2) / t
  const ground = PHYSICS.ballRadius;
  let vy = (ground - from.y - 0.5 * gravity * flightTime * flightTime) / flightTime;

  // The solved arc can be too flat to clear the net — typically a short target
  // struck from deep, where the net sits late in the flight and the ball is
  // already falling by the time it gets there.
  //
  // Solve it directly rather than by trial: work out the vy that puts the ball
  // at the required height exactly over the net, and if that is more lift than
  // the flat arc has, adopt it and stretch the flight time so the ball still
  // lands on the target. Clearing the net wins over keeping the shot fast, so
  // a short target becomes a loopier drop shot instead of a netted drive.
  if (from.z * targetZ < 0) {
    const clearance = NET.height + PHYSICS.ballRadius + netMargin;
    const netFraction = Math.abs(from.z) / Math.abs(targetZ - from.z);

    // Raising vy to clear the net makes the ball land later, which moves the
    // net crossing later in the flight, which changes the height there — so
    // the two constraints have to be solved together. A handful of iterations
    // converges quickly; each pass lifts the arc and re-times the landing.
    for (let attempt = 0; attempt < 24; attempt++) {
      const tNet = flightTime * netFraction;
      const heightAtNet = from.y + vy * tNet + 0.5 * gravity * tNet * tNet;
      if (heightAtNet >= clearance) break;

      // Lift enough to clear the net at the crossing time, with a little extra
      // each pass so the iteration makes progress rather than creeping.
      vy = (clearance - from.y - 0.5 * gravity * tNet * tNet) / tNet + 0.35;

      // Re-time the landing for the new arc: positive root of
      // from.y + vy*t + 0.5*g*t^2 = ground.
      const a = 0.5 * gravity;
      const discriminant = vy * vy - 4 * a * (from.y - ground);
      if (discriminant <= 0) break;
      const landingTime = (-vy - Math.sqrt(discriminant)) / (2 * a);
      if (landingTime <= 0) break;
      flightTime = landingTime;
    }

    // Re-fit the horizontal speed to the (now longer) flight so the ball still
    // lands on the target, compensating for drag the same way as above.
    const lifted = (1 - Math.exp(-k * flightTime)) / k;
    const finalSpeed = lifted > 0 ? distance / lifted : distance / flightTime;
    ball.velocity.x = (dx / distance) * finalSpeed;
    ball.velocity.z = (dz / distance) * finalSpeed;
  }

  ball.velocity.y = vy;
}

/**
 * Launch a lob: a high arc peaking at `apex` metres, landing on the target.
 * Solved from the apex instead of the speed, since a lob is defined by height.
 */
function launchLob(
  ball: BallState,
  from: Vec3,
  targetX: number,
  targetZ: number,
  apex: number,
  gravity: number,
): void {
  const g = -gravity;
  const ground = PHYSICS.ballRadius;
  const peak = Math.max(from.y + 0.8, apex);
  const vy = Math.sqrt(2 * g * (peak - from.y));
  const flightTime = (vy + Math.sqrt(vy * vy + 2 * g * (from.y - ground))) / g;
  const dx = targetX - from.x;
  const dz = targetZ - from.z;
  const distance = Math.max(0.5, Math.hypot(dx, dz));
  const k = PHYSICS.airDrag;
  const reach = (1 - Math.exp(-k * flightTime)) / k;
  const horizontal = distance / reach;
  ball.velocity.x = (dx / distance) * horizontal;
  ball.velocity.z = (dz / distance) * horizontal;
  ball.velocity.y = vy;
}

/** Clamp an aim point to somewhere inside the opponent's half. */
export function clampAim(
  aimX: number,
  aimZ: number,
  side: PlayerSide,
): { x: number; z: number } {
  const dir = attackDir(side);
  const x = clamp(aimX, -COURT.halfWidth + 0.2, COURT.halfWidth - 0.2);
  /*
   * Keep the target on the far side of the net and inside the baseline.
   *
   * The near limit is derived, not chosen. A player may stand no closer than
   * `netKeepout` and may reach `netReach` in front of themselves, so the
   * closest ball anyone can ever play is `netKeepout - netReach`. Allowing an
   * aim shorter than that would create a band of drop shots that are
   * physically unreturnable by either player, which is an instant-win exploit
   * as soon as somebody finds it. The small margin keeps such a shot hard but
   * legal rather than impossible.
   */
  const minZ = PLAYER.netKeepout - PLAYER.netReach + 0.25;
  const maxZ = COURT.halfLength - 0.4;
  /*
   * Depth is measured toward the opponent, signed, so an aim on your own half
   * clamps to the nearest legal point: just over the net. Taking `Math.abs`
   * here used to mirror it instead, so pulling the mouse back toward yourself
   * sent the marker deeper into the far court, the opposite of the hand.
   */
  const depth = clamp(dir * aimZ, minZ, maxZ);
  return { x, z: dir * depth };
}

/**
 * Clamp a serve's aim into the service box it must land in: the box
 * diagonally across from the half the server stands in.
 */
function clampServeAim(snapshot: GameSnapshot, aimX: number, aimZ: number): { x: number; z: number } {
  const side = snapshot.match.server;
  const boxHalf = -serverHalf(snapshot);
  const dir = attackDir(side);
  const along = clamp(boxHalf * aimX, 0.3, COURT.halfWidth - 0.25);
  const depth = clamp(dir * aimZ, 2.2, COURT.serviceLine - 0.25);
  return { x: boxHalf * along, z: dir * depth };
}

/**
 * Where a shot from this side aimed at (x, z) is actually headed before any
 * error: a serve into the service box, anything else into the court. The aim
 * marker draws this.
 */
export function legalAim(
  snapshot: GameSnapshot,
  side: PlayerSide,
  aimX: number,
  aimZ: number,
): { x: number; z: number } {
  const m = snapshot.match;
  if (m.phase === 'serving' && m.server === side && serveRules(snapshot)) {
    return clampServeAim(snapshot, aimX, aimZ);
  }
  return clampAim(aimX, aimZ, side);
}

/**
 * The X half (+1 or -1) of the service box the coming serve must land in, or
 * 0 when serve rules are off. The AI aims with it and receivers shade to it.
 */
export function serviceBoxHalf(snapshot: GameSnapshot): number {
  return -serverHalf(snapshot);
}

// --- Striking ------------------------------------------------------------------

/**
 * Can this player's racket reach the ball right now?
 *
 * Single source of truth so the auto-swing trigger and the swing itself can
 * never disagree. The volume is a flattened dome: full reach at racket height,
 * shrinking as the ball climbs, so a player has to actually be under a high
 * ball rather than swatting anything that drifts overhead.
 */
function canReachBall(snapshot: GameSnapshot, side: PlayerSide): boolean {
  const player = snapshot.players[side];
  const ball = snapshot.ball;
  if (ball.position.y > PLAYER.maxHitHeight) return false;

  // The ball must be travelling toward this player's side. This stops a player
  // hitting a ball that is already on its way back over the net.
  if (defendDir(side) * ball.velocity.z < 0) return false;

  // A player can only reach *toward* the net as far as their own position
  // allows; they cannot lean over it. Without this the two reach volumes meet
  // above the net and the ball is volleyed back and forth at head height
  // forever, never landing, so the point never ends.
  const ballDepth = defendDir(side) * ball.position.z;
  const playerDepth = defendDir(side) * player.position.z;
  if (ballDepth < playerDepth - PLAYER.netReach) return false;

  const dx = ball.position.x - player.position.x;
  const dz = ball.position.z - player.position.z;
  const horizontal = Math.hypot(dx, dz);

  // Reach shrinks with height: at racket height you get the full reach, at the
  // maximum hittable height you get roughly half. Quick reflexes stretch it.
  const attrs = snapshot.config.attributes[side];
  const racketHeight = 1.1;
  const heightExcess = Math.max(0, ball.position.y - racketHeight);
  const heightPenalty = heightExcess / (PLAYER.maxHitHeight - racketHeight);
  const effectiveReach =
    PLAYER.reach * (1 + 0.06 * attributeFactor(attrs.reflexes)) * (1 - 0.5 * heightPenalty);

  if (horizontal > effectiveReach) return false;

  // A ball is only playable on this player's own side of the net. Combined
  // with the net keepout (which is larger than the reach) this guarantees the
  // two players' reach volumes can never overlap.
  return defendDir(side) * ball.position.z >= 0;
}

/**
 * How well a strike is timed, 0..1. A ball met at a comfortable distance from
 * the body, at a comfortable height and out in front is a clean strike; one
 * at full stretch, at the shoe tops or already behind the player is a mishit.
 */
function contactQuality(snapshot: GameSnapshot, side: PlayerSide): number {
  const player = snapshot.players[side];
  const ball = snapshot.ball;
  const attrs = snapshot.config.attributes[side];
  const dx = ball.position.x - player.position.x;
  const dz = ball.position.z - player.position.z;
  const horizontal = Math.hypot(dx, dz);
  const tolerance = 1 + 0.25 * attributeFactor(attrs.reflexes);

  const distanceScore = 1 - clamp(Math.abs(horizontal - 0.95) / (1.25 * tolerance), 0, 1);
  const y = ball.position.y;
  const heightScore =
    y > 2.0 ? 0.85 : y >= 0.6 && y <= 1.7 ? 1 : 1 - clamp((y < 0.6 ? (0.6 - y) * 1.6 : y - 1.7) / 1.1, 0, 1);
  const inFront = attackDir(side) * dz;
  const lateScore = inFront >= -0.3 ? 1 : 1 - clamp((-0.3 - inFront) / (1.2 * tolerance), 0, 1);

  // A fast ball is harder to time cleanly; quick reflexes soften that.
  const pace = Math.hypot(ball.velocity.x, ball.velocity.z);
  const pacePenalty = clamp((pace - 11) / 30, 0, 0.35) * (1 - 0.4 * attributeFactor(attrs.reflexes));

  // Hitting on the run is harder than hitting set: being moved costs control.
  const running = Math.hypot(player.velocity.x, player.velocity.z) / PLAYER.moveSpeed;
  const runPenalty = 0.22 * clamp(running, 0, 1) * (1 - 0.3 * attributeFactor(attrs.consistency));

  return clamp(0.5 * distanceScore + 0.2 * heightScore + 0.3 * lateScore - pacePenalty - runPenalty, 0, 1);
}

/** The distance from the body at which a ball is struck most cleanly. */
export const IDEAL_CONTACT = 0.95;

/**
 * When the auto-swing fires. Not the moment the ball comes into reach: that
 * is at full stretch, a poor contact, and it would leave no window for a
 * deliberate, well-timed click. It waits for the ball's closest approach (or
 * the ideal contact distance), so a player who clicks earlier at the right
 * moment always gets their own shot in first.
 */
function autoSwingMoment(snapshot: GameSnapshot, side: PlayerSide): boolean {
  const p = snapshot.players[side];
  const b = snapshot.ball;
  const d = Math.hypot(b.position.x - p.position.x, b.position.z - p.position.z);
  if (d <= IDEAL_CONTACT) return true;
  const nx = b.position.x + b.velocity.x * TICK - (p.position.x + p.velocity.x * TICK);
  const nz = b.position.z + b.velocity.z * TICK - (p.position.z + p.velocity.z * TICK);
  if (Math.hypot(nx, nz) >= d) return true;
  // About to bounce a second time: take it now or lose the point.
  return b.position.y < 0.4 && b.velocity.y < 0;
}

/** Forehand when the ball is on the player's right (everyone is right-handed). */
function isForehand(snapshot: GameSnapshot, side: PlayerSide): boolean {
  const dx = snapshot.ball.position.x - snapshot.players[side].position.x;
  return dx * rightDir(side) >= 0;
}

/**
 * Shot error, in metres of standard deviation on the landing spot. Points in
 * this game can only end when someone misses or cannot reach the ball, so
 * error is what ends rallies: too little and two good players rally forever,
 * too much and nothing lands. `mishit` is the extra error of a badly timed
 * strike over a perfect one. Tuned with test/match.check.ts.
 */
const SHOT_ERROR = { base: 0.34, mishit: 1.5 };

const SMASH_SPEC: ShotSpec = { label: 'Smash', speed: 1.3, spin: 0.1, netMargin: 0.1, scatter: 0.9 };

function trySwing(
  snapshot: GameSnapshot,
  side: PlayerSide,
  input: PlayerInput,
  events: GameEvent[],
  deliberate: boolean,
): void {
  const player = snapshot.players[side];
  const ball = snapshot.ball;

  if (player.swingCooldown > 0) return;
  if (ball.dead) return;

  // You cannot hit your own shot back.
  if (ball.lastHitBy === side) return;

  // A serve must bounce in the box before it can be returned.
  if (ball.isServe) return;

  if (!canReachBall(snapshot, side)) return;

  const attrs = snapshot.config.attributes[side];
  const volley = ball.bouncesSinceHit === 0;
  const smash = volley && ball.position.y > 2.0 && deliberate;
  const type = shotOf(input);
  const forehand = isForehand(snapshot, side);
  const wing = attributeFactor(forehand ? attrs.forehand : attrs.backhand);

  /*
   * Timing. A deliberate click is judged on its contact; the auto-swing is a
   * safety net, so it is capped below a good click and loses half the charge.
   * Positioning still matters for it: a well-placed player auto-swings cleaner.
   */
  let quality = contactQuality(snapshot, side);
  let charge = clamp(Number.isFinite(input.charge) ? input.charge : 0, 0, 1);
  if (!deliberate) {
    quality = Math.min(quality * 0.85, 0.6 + 0.15 * attributeFactor(attrs.consistency));
    charge *= 0.5;
  }

  const spec = smash ? SMASH_SPEC : SHOT_SPECS[type];
  let speed = SHOT.basePower + (SHOT.maxPower - SHOT.basePower) * charge;
  speed *= 1 + 0.08 * attributeFactor(attrs.power) + 0.04 * wing;
  speed *= spec.speed;
  // A clean strike carries more pace; a mishit loses some.
  speed *= 0.82 + 0.22 * quality;

  let aim = clampAim(input.aimX, input.aimZ, side);
  const dir = attackDir(side);
  if (type === 'drop' && !smash) {
    // A drop shot only goes short: keep it in front of the service line.
    const minZ = PLAYER.netKeepout - PLAYER.netReach + 0.25;
    aim = { x: aim.x, z: dir * clamp(dir * aim.z, minZ, COURT.serviceLine * 0.6) };
  }
  // The auto-swing plays safe, pulling the ball in from the lines.
  if (!deliberate) aim = { x: aim.x * 0.75, z: aim.z };

  if (snapshot.config.shotError) {
    let sigma = SHOT_ERROR.base + SHOT_ERROR.mishit * Math.pow(1 - quality, 1.3);
    sigma *= spec.scatter;
    sigma *= 1 + 0.5 * charge;
    sigma *= 1 - 0.3 * attributeFactor(attrs.accuracy);
    sigma *= 1 - 0.15 * wing;
    sigma *= 1 - 0.15 * attributeFactor(attrs.consistency);
    sigma *= 1 + 0.6 * (1 - player.stamina);
    if (volley) sigma *= 1 - 0.3 * attributeFactor(attrs.volley);
    aim = {
      x: aim.x + gaussian(snapshot) * sigma,
      z: aim.z + dir * gaussian(snapshot) * sigma * 1.3,
    };
  }

  const gravity = gravityFor(spec.spin);
  if (type === 'lob' && !smash) {
    // A charged lob is lower and faster (an attacking lob); uncharged floats high.
    launchLob(ball, ball.position, aim.x, aim.z, 6.4 - 2 * charge, gravity);
  } else {
    launchBall(ball, ball.position, aim.x, aim.z, speed, gravity, spec.netMargin);
  }
  ball.spin = spec.spin;
  ball.lastHitBy = side;
  ball.bouncesSinceHit = 0;
  ball.isServe = false;
  ball.netCord = false;
  ball.rallyHits += 1;
  // The call belongs to the shot that landed, and this is a new one.
  snapshot.call = null;

  player.swingCooldown = PLAYER.swingCooldown;
  player.swingTimer = 0.22;
  player.stamina = Math.max(0, player.stamina - (0.004 + 0.01 * charge));
  if (quality >= PERFECT_QUALITY) snapshot.stats[side].perfectShots += 1;

  events.push({
    type: 'hit',
    side,
    power: charge,
    quality,
    shot: smash ? 'smash' : volley && type !== 'lob' && type !== 'drop' ? 'volley' : type,
  });
}

function serve(
  snapshot: GameSnapshot,
  side: PlayerSide,
  input: PlayerInput,
  events: GameEvent[],
): void {
  const ball = snapshot.ball;
  const player = snapshot.players[side];
  const attrs = snapshot.config.attributes[side];
  const rules = serveRules(snapshot);
  const type = shotOf(input);
  // Plain click is the safe kick serve; flat is the big one; slice swings.
  const spec = type === 'flat' ? SERVE_SPECS.flat : type === 'slice' ? SERVE_SPECS.slice : SERVE_SPECS.topspin;
  const charge = clamp(Number.isFinite(input.charge) ? input.charge : 0, 0, 1);
  const serveF = attributeFactor(attrs.serve);

  let speed = SHOT.servePower + (SHOT.maxPower - SHOT.servePower) * charge;
  speed *= (1 + 0.08 * serveF) * spec.speed;

  let aim = rules ? clampServeAim(snapshot, input.aimX, input.aimZ) : clampAim(input.aimX, input.aimZ, side);
  if (snapshot.config.shotError) {
    let sigma = (0.2 + 0.55 * Math.pow(charge, 1.3)) * spec.scatter;
    sigma *= 1 - 0.35 * serveF;
    sigma *= 1 + 0.4 * (1 - player.stamina);
    aim = {
      x: aim.x + gaussian(snapshot) * sigma,
      z: aim.z + attackDir(side) * gaussian(snapshot) * sigma * 1.2,
    };
  }

  launchBall(ball, ball.position, aim.x, aim.z, speed, gravityFor(spec.spin), spec.netMargin);
  ball.spin = spec.spin;
  ball.lastHitBy = side;
  ball.bouncesSinceHit = 0;
  ball.dead = false;
  ball.isServe = rules;
  ball.netCord = false;
  ball.rallyHits = 1;

  if (snapshot.match.serveNumber === 1) snapshot.stats[side].firstServes += 1;
  snapshot.match.phase = 'rally';
  player.swingCooldown = PLAYER.swingCooldown;
  player.swingTimer = 0.22;
  player.stamina = Math.max(0, player.stamina - 0.006 * charge);
  events.push({ type: 'hit', side, power: charge, quality: 1, shot: 'serve' });
}

/**
 * After the point the ball rolls on by itself, bouncing off the ground, the
 * net and the boards, instead of stopping dead where it was called.
 */
function coastBall(snapshot: GameSnapshot, dt: number): void {
  const { position: p, velocity: v } = snapshot.ball;
  const before = p.z;
  v.y += PHYSICS.gravity * dt;
  p.x += v.x * dt;
  p.y += v.y * dt;
  p.z += v.z * dt;
  if (p.y < PHYSICS.ballRadius) {
    p.y = PHYSICS.ballRadius;
    v.y = v.y < -0.6 ? -v.y * PHYSICS.bounceRestitution : 0;
    v.x *= 0.9;
    v.z *= 0.9;
  }
  if (before > 0 !== p.z > 0 && p.y < NET.height) {
    p.z = before;
    v.z *= -0.15;
  }
  const wideLimit = COURT.halfWidth + COURT.runoffX + 1.3;
  const farLimit = COURT.halfLength + COURT.runoffZ + 6.6;
  if (Math.abs(p.x) > wideLimit) {
    p.x = Math.sign(p.x) * wideLimit;
    v.x *= -0.35;
  }
  if (Math.abs(p.z) > farLimit) {
    p.z = Math.sign(p.z) * farLimit;
    v.z *= -0.35;
  }
}

function stepBall(snapshot: GameSnapshot, dt: number, events: GameEvent[]): void {
  const ball = snapshot.ball;
  if (ball.dead) return;

  const from = { ...ball.position };

  // Air drag, then (spin-adjusted) gravity.
  const drag = Math.max(0, 1 - PHYSICS.airDrag * dt);
  ball.velocity.x *= drag;
  ball.velocity.z *= drag;
  ball.velocity.y += gravityFor(ball.spin) * dt;

  ball.position.x += ball.velocity.x * dt;
  ball.position.y += ball.velocity.y * dt;
  ball.position.z += ball.velocity.z * dt;

  // --- Net ---
  // Detect the crossing rather than testing the current position, so a fast
  // ball cannot tunnel straight through the net between two ticks.
  // The height that counts is the one at the net itself: a fast ball is up to
  // 40cm past it by the end of the tick.
  const crossedNet = from.z > 0 !== ball.position.z > 0;
  const atNet = crossedNet ? from.z / (from.z - ball.position.z) : 0;
  const netY = from.y + (ball.position.y - from.y) * atNet;
  const tape = NET.height + PHYSICS.ballRadius;
  if (crossedNet && netY < tape - NET.cordBand) {
    // Into the net: the striker loses the point (or, on a serve, it is a fault).
    const striker = ball.lastHitBy;
    ball.position.x = from.x + (ball.position.x - from.x) * atNet;
    ball.position.y = Math.max(PHYSICS.ballRadius, netY);
    ball.position.z = from.z > 0 ? 0.01 : -0.01;
    ball.velocity.z *= -NET.clipDamping;
    ball.velocity.x *= NET.clipDamping;
    ball.velocity.y = Math.min(ball.velocity.y, 0);
    events.push({ type: 'net' });
    if (ball.isServe) {
      fault(snapshot, events);
    } else if (striker !== null) {
      awardPoint(snapshot, other(striker), 'net', events);
    }
    return;
  }
  if (crossedNet && netY < tape) {
    // Clipped the tape: the ball loses pace, pops up and dribbles over. In a
    // rally it stays live; a serve that does this and lands in is a let.
    ball.velocity.z *= 0.55;
    ball.velocity.x *= 0.7;
    ball.velocity.y = Math.abs(ball.velocity.y) * 0.3 + 0.6;
    ball.position.y = tape;
    ball.netCord = true;
  }

  // --- Ground ---
  if (ball.position.y - PHYSICS.ballRadius <= 0) {
    /*
     * Go back to the exact point of contact. The end of the tick is up to 45cm
     * further on for a hard shot, and judging the ball there called one in
     * four "out" balls wrongly.
     */
    const fall = from.y - ball.position.y;
    const touch = fall > 0 ? clamp((from.y - PHYSICS.ballRadius) / fall, 0, 1) : 0;
    ball.position.x = from.x + (ball.position.x - from.x) * touch;
    ball.position.z = from.z + (ball.position.z - from.z) * touch;
    ball.position.y = PHYSICS.ballRadius;
    /** The rest of this tick, travelled after the bounce. */
    const carryOn = () => {
      const left = dt * (1 - touch);
      ball.position.x += ball.velocity.x * left;
      ball.position.y += ball.velocity.y * left;
      ball.position.z += ball.velocity.z * left;
    };
    const bounce = bounceFor(snapshot.config.surface, ball.spin);
    ball.velocity.y = Math.abs(ball.velocity.y) * bounce.restitution;
    ball.velocity.x *= bounce.friction;
    ball.velocity.z *= bounce.friction;
    ball.spin *= SPIN_AFTER_BOUNCE;
    ball.bouncesSinceHit += 1;
    events.push({ type: 'bounce', position: { ...ball.position } });

    const striker = ball.lastHitBy;
    if (striker === null) return;

    if (ball.bouncesSinceHit === 1) {
      if (ball.isServe) {
        // A serve must land in the box diagonally across.
        const call = callServe(ball.position.x, ball.position.z, snapshot.match.server, serviceBoxHalf(snapshot));
        snapshot.call = call;
        if (call.out) {
          events.push({ type: 'out' });
          fault(snapshot, events);
          reviewIfClose(snapshot);
        } else if (ball.netCord) {
          letServe(snapshot, events);
        } else {
          ball.isServe = false;
          if (snapshot.match.serveNumber === 1) snapshot.stats[striker].firstServesIn += 1;
          carryOn();
        }
        return;
      }
      // First bounce decides in/out.
      const landedOnStrikerSide = defendDir(striker) * ball.position.z > 0;
      const call = callRally(ball.position.x, ball.position.z);
      snapshot.call = landedOnStrikerSide ? null : call;
      if (call.out) {
        events.push({ type: 'out' });
        awardPoint(snapshot, other(striker), 'out', events);
        reviewIfClose(snapshot);
        return;
      }
      // Landing on the striker's own side means it never crossed: also out.
      if (landedOnStrikerSide) {
        events.push({ type: 'out' });
        awardPoint(snapshot, other(striker), 'out', events);
        return;
      }
      carryOn();
      return;
    }

    if (ball.bouncesSinceHit >= 2) {
      // Two bounces before the opponent returned it: the striker wins.
      awardPoint(snapshot, striker, 'double-bounce', events);
      reviewIfClose(snapshot);
    }
  }

  // A ball that leaves the playfield. Before it has bounced it is out (or a
  // fault); after a good bounce it is a winner nobody reached, which used to be
  // scored against the striker however good the shot was.
  const farLimit = COURT.halfLength + COURT.runoffZ + 6;
  const wideLimit = COURT.halfWidth + COURT.runoffX + 6;
  if (Math.abs(ball.position.z) > farLimit || Math.abs(ball.position.x) > wideLimit) {
    const striker = ball.lastHitBy;
    if (striker === null) {
      ball.dead = true;
    } else if (ball.isServe) {
      events.push({ type: 'out' });
      fault(snapshot, events);
    } else if (ball.bouncesSinceHit >= 1) {
      awardPoint(snapshot, striker, 'winner', events);
      reviewIfClose(snapshot);
    } else {
      events.push({ type: 'out' });
      awardPoint(snapshot, other(striker), 'out', events);
    }
  }
}

/**
 * Advance the world by one fixed tick.
 *
 * Returns the events that happened, for sound and UI callouts. The snapshot is
 * mutated in place; callers that need to send it should serialise it after.
 */
export function step(
  snapshot: GameSnapshot,
  inputs: [PlayerInput, PlayerInput],
  dt: number = TICK,
): GameEvent[] {
  const events: GameEvent[] = [];
  const match = snapshot.match;

  // A paused match (an opponent has dropped) freezes completely: no movement,
  // no physics, no clocks. The score and positions are preserved exactly, so
  // the rejoining player resumes mid-point rather than losing the rally.
  if (snapshot.paused) return events;

  // Record what we consumed, so the guest can tell which of its predicted
  // inputs the host has now accounted for.
  snapshot.ackedSeq[0] = inputs[0].seq;
  snapshot.ackedSeq[1] = inputs[1].seq;

  stepPlayer(snapshot, 0, inputs[0], dt);
  stepPlayer(snapshot, 1, inputs[1], dt);
  keepServerInPlace(snapshot, 0);
  keepServerInPlace(snapshot, 1);

  if (match.phase === 'point-over') {
    match.resetTimer -= dt;
    if (snapshot.ball.dead) coastBall(snapshot, dt);
    if (match.resetTimer <= 0) resetForNextPoint(snapshot);
    snapshot.tick += 1;
    return events;
  }

  if (match.phase === 'match-over') {
    snapshot.tick += 1;
    return events;
  }

  if (match.phase === 'serving') {
    // The ball rides along with the server until they strike it.
    snapshot.ball.position = serveBallPosition(snapshot);
    snapshot.ball.velocity = vec();

    if (inputs[match.server].shoot) {
      serve(snapshot, match.server, inputs[match.server], events);
    }
    snapshot.tick += 1;
    return events;
  }

  // Rally: both players may swing, then the ball moves.
  for (const side of [0, 1] as PlayerSide[]) {
    const input = inputs[side];
    const ball = snapshot.ball;

    // A click always attempts a swing (trySwing re-checks reach itself), so
    // the player can volley deliberately.
    if (input.shoot) {
      trySwing(snapshot, side, input, events, true);
      continue;
    }

    // Auto-swing is the safety net for a player who does not click, so it only
    // fires once the ball has bounced and is at a comfortable hitting height.
    // Volleying straight out of the air has to be a deliberate click, which is
    // what stops two well-positioned players from rallying in mid-air forever.
    // A serve still in the air cannot be returned until it has bounced in.
    const isGroundstroke = ball.bouncesSinceHit >= 1;
    const comfortableHeight = ball.position.y <= PLAYER.autoSwingHeight;
    if (isGroundstroke && comfortableHeight && canReachBall(snapshot, side) && autoSwingMoment(snapshot, side)) {
      trySwing(snapshot, side, input, events, false);
    }
  }

  stepBall(snapshot, dt, events);
  snapshot.tick += 1;
  return events;
}

/**
 * Advance ONLY one player, for client-side prediction on the guest.
 *
 * The guest must not run `step`: that simulates the ball and the match clock
 * too, and since the guest never receives the opponent's inputs its ball
 * immediately diverges from the host's. It also advances `snapshot.tick`, which
 * made the guest's clock race ahead of the 20Hz snapshot stream so every
 * incoming snapshot looked stale and was discarded. The guest then rendered a
 * ball nobody was updating, which is why the ball appeared to vanish.
 *
 * Predicting only the local player keeps movement responsive while leaving the
 * ball, the score and the tick strictly authoritative.
 */
export function predictPlayer(
  snapshot: GameSnapshot,
  side: PlayerSide,
  input: PlayerInput,
  dt: number = TICK,
): void {
  if (snapshot.paused) return;
  stepPlayer(snapshot, side, input, dt);
  keepServerInPlace(snapshot, side);
}
