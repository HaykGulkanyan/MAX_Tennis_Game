/** One person standing on a 3D set, in a scene or at a place on the city map. */

import { memo, useEffect, useRef } from 'react';
import type React from 'react';
import { useFrame } from '@react-three/fiber';
import type * as THREE from 'three';

import type { Avatar } from '../../game/avatar';
import { Player } from '../../scene/Actors';
import { drivePlayer } from '../../scene/PlayerModel';
import type { PlayerDrive } from '../../scene/PlayerModel';

export type Actor = { id: string; color: string; avatar: Avatar; x: number; z: number };

export const StageActor = memo(function StageActor(props: {
  actor: Actor;
  /** Who they look at; null faces the camera. */
  lookAt: { x: number; z: number } | null;
  /** Changes when they should celebrate. */
  cheer: number;
  talking: boolean;
  /** Indoors: no rackets. */
  indoors: boolean;
}): React.ReactElement {
  const outer = useRef<THREE.Group>(null);
  const root = useRef<THREE.Group>(null);
  const yaw = useRef<number | null>(null);
  const drive = useRef<PlayerDrive>({
    vx: 0,
    vz: 0,
    swingTimer: 0,
    ballSide: 0,
    ballY: 0,
    incoming: 0,
    serving: false,
    celebrating: false,
    relaxed: true,
  });

  useEffect(() => {
    if (!props.cheer) return;
    drive.current.celebrating = true;
    const t = window.setTimeout(() => {
      drive.current.celebrating = false;
    }, 500);
    return () => window.clearTimeout(t);
  }, [props.cheer]);

  useFrame((_, dt) => {
    const { x, z } = props.actor;
    // Mostly toward who they listen to, partly toward the camera.
    let dx = 0;
    let dz = -1;
    if (props.lookAt) {
      const lx = props.lookAt.x - x;
      const lz = props.lookAt.z - z;
      const len = Math.hypot(lx, lz) || 1;
      // Whoever speaks opens up to the camera, so their face is seen.
      const toward = props.talking ? 0.45 : 0.65;
      dx = (lx / len) * toward;
      dz = (lz / len) * toward - (1 - toward);
    }
    const target = Math.atan2(-dx, -dz);
    if (yaw.current === null) yaw.current = target;
    yaw.current += Math.atan2(Math.sin(target - yaw.current), Math.cos(target - yaw.current)) * (1 - Math.exp(-5 * dt));
    if (outer.current) outer.current.rotation.y = yaw.current;
    drive.current.talking = props.talking;
    drive.current.hideRacket = props.indoors;
    if (root.current) drivePlayer(root.current, drive.current);
  });

  return (
    <group ref={outer} position={[props.actor.x, 0, props.actor.z]}>
      <Player ref={root} color={props.actor.color} avatar={props.actor.avatar} side={1} />
    </group>
  );
});
