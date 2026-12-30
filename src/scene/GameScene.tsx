/**
 * The render loop: the seam between the simulation and three.js.
 *
 * The single most important rule in this file is that NOTHING here triggers a
 * React re-render per frame. The engine owns a plain mutable snapshot; this
 * component reads it inside `useFrame` and writes straight into THREE objects
 * through refs. React renders the scene graph once; after that, animation is
 * pure mutation. Putting ball position into React state instead would re-render
 * the whole tree 60 times a second and drop the framerate through the floor.
 *
 * The HUD does need to re-render, but only on score and phase changes, which is
 * a few times a minute; that goes through the zustand store, throttled below.
 */

import { useCallback, useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';

import { Court } from './Court';
import { Confetti, MatchEffects, WinnersCup } from './MatchEffects';
import { ENTRANCE, ease, entrancePart, entrancePose, finalePose, walkOn } from './director';
import type { CameraPose } from './director';
import { reducedMotion } from './fx';
import { useCareer } from '../career/useCareer';
import { pressurePoint } from '../game/pressure';
import { AimMarker, Ball, BallShadow, Player } from './Actors';
import { BallMark, FLIGHT_FRAMES, REVIEW_FOV, reviewBall, reviewView } from './LineCheck';
import { drivePlayer, type PlayerDrive } from './PlayerModel';
import { Engine } from '../game/engine';
import { legalAim } from '../game/simulation';
import type { InputController } from '../game/input';
import { PHYSICS } from '../game/constants';
import { VENUE_SURFACE } from '../game/rules';
import { useStore } from '../state/store';
import type { LineCall, PlayerSide, Vec3 } from '../game/types';

type Props = {
  engine: Engine;
  input: InputController;
  /** Which side this client's camera follows. */
  side: PlayerSide;
  /** Still behind the loading screen: the walk-on waits. */
  loading: boolean;
  /** Hold play too while loading. Never online, where the other player is already on court. */
  hold: boolean;
};

/**
 * Broadcast camera placement. Kept here rather than inline so the frame loop
 * and the initial camera agree; if they disagree the view lurches on mount.
 */
const CAMERA = {
  /** Sideways offset that turns the end-on corridor into a 3/4 view. */
  sideOffset: 13,
  height: 12,
  /** Distance behind this player's baseline. */
  depth: 18,
  fov: 50,
} as const;

/**
 * Per-mode camera rigs.
 *
 * `fov` is applied to the shared camera each frame rather than at mount, so
 * switching mode mid-rally takes effect immediately.
 *
 * A note on aiming, which constrains these more than looks do: the aim point
 * is the cursor raycast onto the ground plane, so the flatter the camera, the
 * further the aim slides per pixel of mouse movement. Measured over a 5% mouse
 * move, the broadcast rig sweeps about 86m of court depth (coarse but always
 * on court), third person about 0.4m and first person about 0.3m (precise).
 * The closer rigs are therefore better for placement, at the cost of seeing
 * less of the court.
 */
const RIGS = {
  broadcast: {
    fov: 50,
    /** Fixed vantage; does not follow the player's depth. */
    follow: 0.14,
    eyeHeight: CAMERA.height,
    back: CAMERA.depth,
    side: CAMERA.sideOffset,
    lookHeight: 0.6,
    lookAhead: -1.0,
    hideSelf: false,
  },
  third: {
    fov: 62,
    follow: 0.9,
    eyeHeight: 3.4,
    back: 6.2,
    side: 0,
    lookHeight: 1.0,
    lookAhead: 9,
    hideSelf: false,
  },
  first: {
    fov: 72,
    follow: 1,
    eyeHeight: 1.62,
    /*
     * Just behind the player's centre. Sitting exactly on it makes the view
     * pivot around the camera itself, so backing up barely changes the image
     * and depth becomes unreadable; a small offset keeps the motion legible
     * and keeps the racket in frame.
     */
    back: 0.75,
    side: 0,
    lookHeight: 0.72,
    lookAhead: 11,
    /** Your own body would otherwise fill the screen. */
    hideSelf: true,
  },
} as const;

/**
 * Screen height of the horizon, in normalised device coordinates.
 *
 * Anything above this projects into the sky and can never hit the ground
 * plane, so the aim raycast has to be kept below it. Derived from the camera's
 * own orientation, so it stays correct for every rig. The small margin keeps
 * the aim off the horizon itself, where the ray is so near-parallel to the
 * ground that it lands absurdly far away.
 */
function horizonNdcY(camera: THREE.Camera): number {
  scratchHorizon.dir.set(0, 0, -1).applyQuaternion(camera.quaternion);
  // Pitch below horizontal; if the camera looks up, there is no usable ground.
  const pitch = Math.asin(THREE.MathUtils.clamp(-scratchHorizon.dir.y, -1, 1));
  if (!(camera instanceof THREE.PerspectiveCamera)) return 0.9;
  const halfFov = THREE.MathUtils.degToRad(camera.fov) / 2;
  if (pitch <= 0) return -0.15;
  /*
   * Where the horizon falls within the vertical frustum, as -1..1. Looking
   * down puts the horizon ABOVE the centre of the screen, so this is positive.
   * It was once negated, which put the "horizon" at the bottom edge and
   * clamped every pointer position there: the aim froze in one spot whatever
   * the mouse did.
   */
  const y = Math.tan(pitch) / Math.tan(halfFov);
  return THREE.MathUtils.clamp(y - 0.04, -0.98, 0.98);
}

const scratchHorizon = { dir: new THREE.Vector3() };

function newDrive(): PlayerDrive {
  return {
    vx: 0, vz: 0, swingTimer: 0, ballSide: 0, ballY: 0, incoming: 0, serving: false, celebrating: false,
  };
}

/** Reusable scratch objects, so the frame loop never allocates. */
const scratch = {
  ray: new THREE.Raycaster(),
  pointer: new THREE.Vector2(),
  courtPlane: new THREE.Plane(new THREE.Vector3(0, 1, 0), 0),
  hit: new THREE.Vector3(),
  desiredCamera: new THREE.Vector3(),
  desiredTarget: new THREE.Vector3(),
  camRight: new THREE.Vector3(),
  camForward: new THREE.Vector3(),
};

export function GameScene({ engine, input, side, loading, hold }: Props) {
  const { camera, gl } = useThree();

  const player0 = useRef<THREE.Group>(null);
  const player1 = useRef<THREE.Group>(null);
  const ball = useRef<THREE.Group>(null);
  const ballShadow = useRef<THREE.Mesh>(null);
  const aim = useRef<THREE.Group>(null);
  const mark = useRef<THREE.Group>(null);
  /** The bird's-eye check: the flight to replay, and how far into it we are. */
  const check = useMemo(() => ({ path: [] as Vec3[], flight: [] as Vec3[], call: null as LineCall | null, t: 0, wasAbove: false }), []);

  const profiles = useStore((s) => s.profiles);
  const syncMatch = useStore((s) => s.syncMatch);
  const syncDetail = useStore((s) => s.syncDetail);
  const setShot = useStore((s) => s.setShot);
  /*
   * Subscribing here re-renders the scene when the player switches camera,
   * which is exactly once per switch rather than per frame, so it is cheap.
   * The frame loop reads the value through this binding.
   */
  const cameraMode = useStore((s) => s.cameraMode);
  const lineCheck = useStore((s) => s.lineCheck);
  /** The walk-on before the match, and the winner's shot after it. */
  const entrance = useStore((s) => s.entrance !== null);
  const finale = useStore((s) => s.screen === 'match-over');
  const winner = useStore((s) => s.winner);
  const career = useStore((s) => s.mode === 'career');
  const title = useCareer((s) => s.lastMission?.titleWon);
  const finaleClock = useRef(0);
  const still = useMemo(reducedMotion, []);
  /** Where this match is played; set by the venue vote before it starts. */
  const venue = useStore((s) => s.venue);

  /**
   * Smoothed camera target, so the view glides instead of snapping. It starts
   * where the frame loop will want it rather than at the origin, or the view
   * visibly swings across the court for the first half second after mounting.
   */
  const cameraLook = useMemo(
    () => new THREE.Vector3(0, 0.6, (side === 0 ? -1 : 1) * -1.0),
    [side],
  );
  const readSnapshot = useCallback(() => engine.snapshot, [engine]);
  const pointerRef = useRef({ x: 0, y: 0, inside: false });
  /** Per-player animation inputs, reused every frame. */
  const drives = useMemo<[PlayerDrive, PlayerDrive]>(() => [newDrive(), newDrive()], []);

  // Track the pointer in normalised device coordinates. We raycast from this
  // each frame onto the court plane to get the aim point in world space.
  useEffect(() => {
    const canvas = gl.domElement;

    const onMove = (event: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      pointerRef.current.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      pointerRef.current.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
      pointerRef.current.inside = true;
    };
    const onLeave = () => {
      pointerRef.current.inside = false;
    };

    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerleave', onLeave);
    return () => {
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerleave', onLeave);
    };
  }, [gl]);

  // Throttle the HUD mirror. The score only changes a handful of times a
  // match, but comparing every frame would still churn the store, so we only
  // look a few times a second.
  const lastSync = useRef(0);

  useFrame((_, delta) => {
    // 1. Aim: project the pointer onto the court plane and hand the world
    // coordinates to the input controller, which folds them into the input.
    if (pointerRef.current.inside) {
      /*
       * A ray aimed above the horizon never meets the ground, so it returns
       * nothing and the aim would silently freeze wherever it last landed.
       * That is rare in the broadcast view but constant in first person, where
       * the camera looks nearly level and the whole upper half of the screen
       * is sky. Clamping the pointer below the horizon keeps aiming continuous
       * instead of sticking, so the marker always tracks the mouse.
       */
      const horizonY = horizonNdcY(camera);
      const clampedY = Math.min(pointerRef.current.y, horizonY);
      scratch.pointer.set(pointerRef.current.x, clampedY);
      scratch.ray.setFromCamera(scratch.pointer, camera);
      if (scratch.ray.ray.intersectPlane(scratch.courtPlane, scratch.hit)) {
        input.setAimPoint(scratch.hit.x, scratch.hit.z);
      }
    }

    // 2. Advance the simulation. The engine runs its own fixed-step clock
    // internally, so a variable frame delta is fine here.
    if (!hold) engine.advance(delta);

    const snapshot = engine.snapshot;

    // Keep the last moments of the flight, and set them aside when the ball lands.
    const live = snapshot.match.phase === 'rally';
    if (live) {
      check.path.push({ ...snapshot.ball.position });
      if (check.path.length > FLIGHT_FRAMES) check.path.shift();
    } else if (snapshot.match.phase === 'serving') {
      check.path.length = 0;
    }
    const call = snapshot.call ?? null;
    if (call && (check.call?.x !== call.x || check.call.z !== call.z)) {
      check.flight = check.path.slice(0, -1);
    }
    check.call = call;
    const reviewing = !!snapshot.review && call !== null && lineCheck && !finale;
    check.t = reviewing ? check.t + Math.min(delta, 0.5) : 0;
    const review = reviewing ? reviewView(check.t, call.margin) : null;
    const above = review?.above ?? false;

    // 3. Push state into the scene graph.
    const groups: [THREE.Group | null, THREE.Group | null] = [
      player0.current,
      player1.current,
    ];
    for (let i = 0; i < 2; i++) {
      const group = groups[i];
      if (!group) continue;
      const state = snapshot.players[i];
      group.position.set(state.position.x, 0, state.position.z);

      /*
       * Everything else the model needs to animate itself: how fast and which
       * way it runs, when a swing starts, which side the ball is on (forehand
       * or backhand), and whether to get ready, serve or celebrate. Written
       * into a reused object, so the frame loop still never allocates.
       */
      const drive = drives[i];
      const b = snapshot.ball;
      const match = snapshot.match;
      // The model's right hand is +X in its own space; side 0 is turned round.
      const rightSign = i === 0 ? -1 : 1;
      // Player 0 defends -Z, so a ball coming to them travels toward -Z.
      const towardSign = i === 0 ? -1 : 1;
      drive.vx = state.velocity.x;
      drive.vz = state.velocity.z;
      drive.swingTimer = state.swingTimer;
      drive.ballSide = (b.position.x - state.position.x) * rightSign;
      drive.ballY = b.position.y;
      const coming =
        match.phase === 'rally' && !b.dead && b.lastHitBy !== null && b.lastHitBy !== i &&
        b.velocity.z * towardSign > 0.5;
      drive.incoming = coming
        ? THREE.MathUtils.smoothstep(-Math.abs(b.position.z - state.position.z), -9, -2.5)
        : 0;
      drive.serving = match.phase === 'serving' && match.server === i;
      drive.celebrating =
        (match.phase === 'point-over' && match.lastPointWinner === i) ||
        (match.phase === 'match-over' && match.winner === i);
      drive.relaxed = entrance || (finale && winner !== null && winner !== i);
      drive.dejected = finale && winner !== null && winner !== i;
      if (finale && winner !== null) {
        drive.vx = 0;
        drive.vz = 0;
        drive.incoming = 0;
        // Let go and start again, so the winner keeps celebrating.
        drive.celebrating = winner === i && finaleClock.current % 2.6 < 2.2;
      }
      drivePlayer(group, drive);
    }

    // The set pieces are about the players: no ball hanging in the air.
    if (above && call && ball.current) reviewBall(check.t, check.flight, call, ball.current.position);
    if (mark.current) {
      mark.current.visible = above && !!review?.landed;
      if (call) mark.current.position.set(call.x, 0, call.z);
    }
    if (ball.current) ball.current.visible = !entrance && !finale && !review?.landed;
    if (ballShadow.current) ballShadow.current.visible = !entrance && !finale && !review?.landed;

    if (ball.current && !above) {
      const p = snapshot.ball.position;
      if (engine.role === 'guest' || engine.role === 'spectator') {
        /*
         * A guest's snapshot only updates at the host's 20Hz broadcast rate,
         * so snapping the ball straight to it makes the ball jump three frames
         * at a time and look like it is teleporting or disappearing. Easing
         * toward the authoritative position renders the 60Hz motion between
         * snapshots. The target is still fully authoritative; only the visual
         * catch-up is smoothed.
         */
        const blend = 1 - Math.exp(-28 * delta);
        ball.current.position.x += (p.x - ball.current.position.x) * blend;
        ball.current.position.y += (p.y - ball.current.position.y) * blend;
        ball.current.position.z += (p.z - ball.current.position.z) * blend;
      } else {
        ball.current.position.set(p.x, p.y, p.z);
      }
    }

    // Before a serve the server holds the ball in their free hand. The rules
    // keep it in the air beside them, which is where the serve is struck.
    if (ball.current && snapshot.match.phase === 'serving') {
      const hand = groups[snapshot.match.server]?.getObjectByName('handL');
      if (hand) {
        hand.getWorldPosition(ball.current.position);
        ball.current.position.y += PHYSICS.ballRadius * 0.6;
        ball.current.position.z += (snapshot.match.server === 0 ? 1 : -1) * PHYSICS.ballRadius * 0.8;
      }
    }

    // The blob shadow is the main height cue: it sits under the ball and
    // shrinks and fades as the ball rises.
    if (ballShadow.current) {
      const p = snapshot.ball.position;
      // Falloff is tuned to the heights the ball actually reaches: a rally
      // apexes around 3m, so a gentler curve would leave the shadow nearly
      // constant and useless. Depth is already hard to read on this camera, so
      // the shadow has to carry it.
      // Track the RENDERED ball, not the raw snapshot: on a guest the ball is
      // eased between snapshots, and a shadow following the snapshot directly
      // would visibly detach from the ball it belongs to.
      const shown = ball.current?.position;
      const bx = shown ? shown.x : p.x;
      const by = shown ? shown.y : p.y;
      const bz = shown ? shown.z : p.z;
      const height = Math.max(0, by - PHYSICS.ballRadius);
      const scale = THREE.MathUtils.clamp(1 - height / 6, 0.25, 1);
      ballShadow.current.position.set(bx, 0.02, bz);
      ballShadow.current.scale.setScalar(scale);
      const material = ballShadow.current.material as THREE.Material & {
        opacity: number;
      };
      material.opacity = THREE.MathUtils.clamp(0.42 * scale, 0.05, 0.42);
    }

    // The aim marker must show where the ball will ACTUALLY land, which is the
    // clamped target, not the raw cursor position. Drawing the raw aim let the
    // ring sit on your own half or behind your baseline while the shot went
    // somewhere else entirely, so the marker was actively misleading.
    if (aim.current) {
      /*
       * Drawn from the live mouse aim rather than the snapshot. On the host the
       * snapshot's aim trails the mouse by the fairness delay, and on a guest
       * it is overwritten by each host update, so the ring visibly lagged and
       * stuttered behind the cursor. The shot uses the same point once the
       * input is applied. A spectator has no aim of its own, so it keeps the
       * snapshot's.
       */
      const raw =
        engine.role === 'spectator' ? snapshot.players[side].aim : input.getAim();
      const target = legalAim(snapshot, side, raw.x, raw.z);
      aim.current.position.set(target.x, 0.02, target.z);
      // Grow the ring with charge, so power reads right where you are looking.
      const charge = engine.role === 'spectator' ? 0 : input.getCharge();
      aim.current.scale.setScalar(1 + 0.6 * charge);
      // Hide it when there is no shot to aim: between points and once the
      // match is decided.
      const shotToPlay =
        snapshot.match.phase === 'rally' || snapshot.match.phase === 'serving';
      aim.current.visible = shotToPlay && !entrance && !finale;
    }

    /*
     * 4. Camera. Three rigs, chosen by the player; see RIGS above.
     *
     * The broadcast rig is offset to one side because a camera placed directly
     * behind the player looking down the court reads as a narrow corridor: the
     * court is 8.2m wide but 23.8m long, so end-on it covers about 30% of the
     * screen's width against 56% of its height. Viewed diagonally it covers
     * roughly 52x58%, which is why real tennis is televised from that angle.
     *
     * `follow` controls how much the rig tracks the player's own position.
     * Aiming raycasts the cursor onto the ground, so camera motion slides the
     * aim point under a stationary mouse; the broadcast rig therefore stays
     * put (follow 0.14 sideways, none in depth) while the closer rigs must
     * follow the player to be usable at all, and accept that the aim moves
     * with them.
     */
    const self = snapshot.players[side];
    const behind = side === 0 ? -1 : 1;
    const rig = RIGS[cameraMode];

    if (cameraMode === 'broadcast') {
      scratch.desiredCamera.set(
        rig.side + self.position.x * rig.follow,
        rig.eyeHeight,
        behind * rig.back,
      );
      scratch.desiredTarget.set(
        self.position.x * 0.08,
        rig.lookHeight,
        behind * rig.lookAhead,
      );
    } else {
      // Sit behind the player, looking down the court toward the opponent.
      scratch.desiredCamera.set(
        self.position.x * rig.follow,
        rig.eyeHeight,
        self.position.z + behind * rig.back,
      );
      scratch.desiredTarget.set(
        self.position.x * rig.follow * 0.6,
        rig.lookHeight,
        self.position.z - behind * rig.lookAhead,
      );
    }

    // Match point: the camera leans in toward the server between the points,
    // and is back before anyone has to aim.
    if (cameraMode === 'broadcast' && snapshot.match.phase === 'point-over' && !still) {
      if (pressurePoint(snapshot.match, snapshot.config.format)?.kind === 'match') {
        const server = snapshot.players[snapshot.match.server].position;
        scratch.hit.set(server.x, 1.2, server.z);
        scratch.desiredCamera.lerp(scratch.hit, 0.32);
        scratch.desiredTarget.lerp(scratch.hit, 0.6);
      }
    }

    // The set pieces take the camera over completely.
    let pose: CameraPose | null = null;
    if (entrance) {
      if (!loading) walkOn.t += Math.min(delta, 0.1);
      if (entrancePart(walkOn.t) !== 'court') {
        pose = entrancePose(walkOn.t, side, [snapshot.players[0].position, snapshot.players[1].position]);
      } else {
        // Cut to the match camera, settling in from a little further out.
        const k = ease((walkOn.t - ENTRANCE.court) / (ENTRANCE.end - ENTRANCE.court));
        scratch.desiredCamera.multiplyScalar(1 + 0.16 * (1 - k));
        camera.position.copy(scratch.desiredCamera);
        cameraLook.copy(scratch.desiredTarget);
      }
    } else if (finale && winner !== null) {
      finaleClock.current += still ? 0 : Math.min(delta, 0.1);
      // Your own player, win or lose; an onlooker sees the winner.
      const star = engine.role === 'spectator' ? winner : side;
      pose = finalePose(finaleClock.current, snapshot.players[star].position, star);
    }

    const fov = above ? REVIEW_FOV : (pose?.fov ?? rig.fov);
    if (camera instanceof THREE.PerspectiveCamera && camera.fov !== fov) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }

    // Exponential smoothing, framerate independent. The close rigs snap harder
    // so the view does not lag behind the player they are attached to.
    const followRate = cameraMode === 'broadcast' ? 6 : 16;
    const blend = 1 - Math.exp(-followRate * delta);
    if (pose) {
      camera.position.set(...pose.eye);
      cameraLook.set(...pose.look);
    } else {
      camera.position.lerp(scratch.desiredCamera, blend);
      cameraLook.lerp(scratch.desiredTarget, blend);
    }
    if (above && call && review) {
      // Straight down, with the far end of the court at the top of the screen.
      camera.up.set(0, 0, -behind);
      camera.position.set(call.x, review.height, call.z);
      cameraLook.set(call.x, 0, call.z);
    } else if (check.wasAbove) {
      // Cut back to the match, rather than swooping down across the court.
      camera.up.set(0, 1, 0);
      camera.position.copy(scratch.desiredCamera);
      cameraLook.copy(scratch.desiredTarget);
    }
    check.wasAbove = above;
    camera.lookAt(cameraLook);

    // Hide our own body in first person, or it fills the screen.
    const ownGroup = side === 0 ? player0.current : player1.current;
    if (ownGroup) ownGroup.visible = !rig.hideSelf || pose !== null;
    // From above, a player standing over the mark would hide it.
    for (let i = 0; i < 2; i++) {
      const group = groups[i];
      if (!group || (group === ownGroup && !group.visible)) continue;
      group.visible = !(above && call && Math.hypot(group.position.x - call.x, group.position.z - call.z) < 1.6);
    }

    /*
     * 5. Hand the input controller the camera's basis, flattened onto the
     * ground. With an angled camera the world axes no longer line up with the
     * screen, so WASD has to resolve against what the player actually sees or
     * pressing D sends them diagonally. Doing it here means the controls stay
     * correct automatically if the camera angle is ever retuned.
     */
    scratch.camRight
      .set(1, 0, 0)
      .applyQuaternion(camera.quaternion)
      .setY(0)
      .normalize();
    scratch.camForward
      .set(0, 0, -1)
      .applyQuaternion(camera.quaternion)
      .setY(0)
      .normalize();
    input.setCameraBasis(
      { x: scratch.camRight.x, z: scratch.camRight.z },
      { x: scratch.camForward.x, z: scratch.camForward.z },
    );

    // 5. Mirror the low-frequency match state for the HUD.
    lastSync.current += delta;
    if (lastSync.current >= 0.15) {
      lastSync.current = 0;
      syncMatch({
        scores: snapshot.match.scores,
        games: snapshot.match.games,
        phase: snapshot.match.phase,
        server: snapshot.match.server,
        winner: snapshot.match.winner,
      });
      const m = snapshot.match;
      const round = (v: number) => Math.round((v ?? 1) * 20) / 20;
      syncDetail({
        pressure: snapshot.config ? pressurePoint(m, snapshot.config.format) : null,
        sets: m.sets ?? [0, 0],
        setScores: m.setScores ?? [],
        tiebreak: !!m.tiebreak,
        serveNumber: m.serveNumber === 2 ? 2 : 1,
        stamina: [round(snapshot.players[0].stamina), round(snapshot.players[1].stamina)],
        stats: snapshot.stats,
        surface: snapshot.config?.surface ?? 'hard',
        setsToWin: snapshot.config?.format.setsToWin ?? 1,
        call: m.phase === 'point-over' ? (snapshot.call ?? null) : null,
        review: !!snapshot.review && lineCheck,
      });
      if (engine.role !== 'spectator') setShot(input.getShot());
    }
  });

  return (
    <>
      <Court venue={venue} side={side} />
      <Player ref={player0} color={profiles[0].color} avatar={profiles[0].avatar} side={0} />
      <Player ref={player1} color={profiles[1].color} avatar={profiles[1].avatar} side={1} />
      <Ball ref={ball} />
      <BallShadow ref={ballShadow} />
      <AimMarker ref={aim} />
      <BallMark ref={mark} />
      <MatchEffects snapshot={readSnapshot} surface={VENUE_SURFACE[venue]} />
      {finale && winner !== null && (winner === side || engine.role === 'spectator') && !still && (
        <Confetti x={engine.snapshot.players[winner].position.x} z={engine.snapshot.players[winner].position.z} />
      )}
      {finale && career && winner === side && title && (
        <WinnersCup
          x={engine.snapshot.players[side].position.x + 1.05}
          z={engine.snapshot.players[side].position.z + (side === 0 ? 0.35 : -0.35)}
        />
      )}
    </>
  );
}

/**
 * Where the camera starts. This must match what the frame loop immediately
 * settles on, or the first frames show a visible lurch into position.
 */
export function initialCameraPosition(side: PlayerSide): [number, number, number] {
  const behind = side === 0 ? -1 : 1;
  return [CAMERA.sideOffset, CAMERA.height, behind * CAMERA.depth];
}

/** Field of view, exported so the Canvas and the frame loop cannot disagree. */
export const CAMERA_FOV = CAMERA.fov;
