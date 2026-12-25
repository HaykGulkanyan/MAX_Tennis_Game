/**
 * The opening: a dark title card that waits for a key (browsers only allow
 * sound after one), then a short film on the stadium court, then the title.
 * Any key or click skips it once it is running. Shown once per visit.
 */

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type React from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import * as THREE from 'three';

import { setMusic } from '../../audio/music';
import { initAudio, playBounce, playCrowdCheer, playHit, startCrowdMurmur, stopCrowdMurmur } from '../../audio/sfx';
import { rosterPlayer } from '../../career/roster';
import { DEFAULT_AVATAR } from '../../game/avatar';
import { PHYSICS } from '../../game/constants';
import { Ball } from '../../scene/Actors';
import { Court } from '../../scene/Court';
import { cheer } from '../../scene/crowdMood';
import { ease } from '../../scene/director';
import { StageActor } from '../story/StageActor';
import type { Actor } from '../story/StageActor';

type Beat = { from: number; text: string };
const BEATS: Beat[] = [
  { from: 0.4, text: 'It starts with one ball.' },
  { from: 4, text: 'One court. A full house.' },
  { from: 8, text: 'And somebody across the net who wants it just as much.' },
  { from: 12, text: '' },
];
const TITLE_AT = 12;
const END_AT = 17;
/** The ball's bounces in the first shot. */
const BOUNCE_EVERY = 0.95;
const COURT_Z = -8;

function useCast(): Actor[] {
  return useMemo(() => {
    const cast: Actor[] = [{ id: 'max', color: '#2f7fe8', avatar: DEFAULT_AVATAR, x: -1.1, z: 0 }];
    const rival = rosterPlayer('zara-quinn');
    if (rival) cast.push({ id: rival.id, color: rival.color, avatar: rival.avatar, x: 1.1, z: 0 });
    return cast;
  }, []);
}

function Film(props: { running: boolean; onTime: (t: number) => void }): React.ReactElement {
  const ball = useRef<THREE.Group>(null);
  const t = useRef(0);
  const bounces = useRef(0);
  const cheered = useRef(false);
  const cast = useCast();
  const look = useMemo(() => new THREE.Vector3(), []);

  useFrame(({ camera }, raw) => {
    if (props.running) t.current += Math.min(raw, 0.1);
    const now = t.current;
    props.onTime(now);

    // The ball: bouncing alone, then gone from the later shots.
    if (ball.current) {
      const phase = (now % BOUNCE_EVERY) / BOUNCE_EVERY;
      ball.current.position.set(0, PHYSICS.ballRadius + 4 * 0.85 * phase * (1 - phase), COURT_Z);
      ball.current.visible = now < 4;
      const n = Math.floor(now / BOUNCE_EVERY);
      if (props.running && now < 4 && n > bounces.current) {
        bounces.current = n;
        playBounce();
      }
    }

    if (now < 4) {
      const k = ease(now / 4);
      camera.position.set(1.7 - k * 0.8, 0.4 + k * 0.25, COURT_Z - 2.7 + k * 0.4);
      look.set(0, 0.5, COURT_Z);
    } else if (now < 8) {
      const k = ease((now - 4) / 4);
      // Up and back from inside the court, clear of the stands.
      camera.position.set(-5 + k * 9, 4 + k * 10, -8 - k * 17);
      look.set(0, 1.5, 0);
    } else if (now < TITLE_AT) {
      const k = (now - 8) / 4;
      camera.position.set(-1.6 + k * 1.6, 1.35, -4.6 + k * 0.7);
      look.set(0, 1.3, 0);
    } else {
      const k = (now - TITLE_AT) / 6;
      camera.position.set(9 - k * 5, 6.5 + k * 1.5, -21);
      look.set(0, 4.2, 0);
      if (!cheered.current) {
        cheered.current = true;
        cheer(1.5);
        playHit(1);
        playCrowdCheer(1.4);
      }
    }
    camera.lookAt(look);
  });

  return (
    <>
      <Suspense fallback={null}>
        <Court venue="beach" side={0} />
      </Suspense>
      <Ball ref={ball} />
      <group position={[0, 0, 0.9]}>
        {cast.map((a, i) => (
          <StageActor key={a.id} actor={a} lookAt={{ x: i === 0 ? 1.1 : -1.1, z: -0.4 }} cheer={0} talking indoors={false} />
        ))}
      </group>
    </>
  );
}

export function Opening(props: { onDone: () => void }): React.ReactElement {
  const [running, setRunning] = useState(false);
  const [beat, setBeat] = useState(-1);
  const done = useRef(false);
  const { onDone } = props;

  const finish = useCallback(() => {
    if (done.current) return;
    done.current = true;
    stopCrowdMurmur();
    onDone();
  }, [onDone]);

  const press = useCallback(() => {
    if (running) {
      finish();
      return;
    }
    initAudio();
    setMusic('title');
    startCrowdMurmur();
    setRunning(true);
  }, [finish, running]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || e.key === 'Tab' || e.key === 'Shift') return;
      e.preventDefault();
      if (e.key === 'Escape') finish();
      else press();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [finish, press]);

  const onTime = useCallback(
    (t: number) => {
      if (t >= END_AT) finish();
      let i = -1;
      BEATS.forEach((b, n) => {
        if (t >= b.from) i = n;
      });
      // Same value: React skips the render.
      setBeat(i);
    },
    [finish],
  );

  const title = beat === BEATS.length - 1;
  return (
    <div className="ci-screen" role="dialog" aria-label="Opening film" onClick={press}>
      <Canvas shadows dpr={[1, 1.5]} gl={{ toneMapping: THREE.NoToneMapping, antialias: true }} camera={{ fov: 42, near: 0.05, far: 700, position: [1.7, 0.4, -10.7] }}>
        <Film running={running} onTime={onTime} />
      </Canvas>
      <div className="ci-shade" aria-hidden="true" />
      <div className="ci-bars" aria-hidden="true" />
      {!running && (
        <div className="ci-gate">
          <p className="ci-logo">
            MAX <span>Tennis</span>
          </p>
          <button type="button" className="ci-press" autoFocus onClick={(e) => { e.stopPropagation(); press(); }}>
            Press any key
          </button>
        </div>
      )}
      {running && !title && beat >= 0 && (
        <p className="ci-line" key={beat}>
          {BEATS[beat].text}
        </p>
      )}
      {running && title && (
        <div className="ci-title">
          <p className="ci-logo ci-logo-big">
            MAX <span>Tennis</span>
          </p>
          <p className="ci-tagline">The road to legend</p>
        </div>
      )}
      {running && (
        <button type="button" className="ci-skip" onClick={(e) => { e.stopPropagation(); finish(); }}>
          Skip ▸▸
        </button>
      )}
    </div>
  );
}
