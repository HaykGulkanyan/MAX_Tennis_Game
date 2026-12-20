/**
 * A live 3D preview of a player, with camera angles: full body from the front,
 * the side, the back, and a close-up of the face. Drag to turn the player.
 * Used by the character creator and the collection.
 */

import { Suspense, useRef, useState } from 'react';
import type React from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';

import type { Avatar } from '../../game/avatar';
import { Player } from '../../scene/Actors';

const ANGLES = ['front', 'side', 'back', 'face'] as const;
type Angle = (typeof ANGLES)[number];
const ANGLE_LABELS: Record<Angle, string> = { front: 'Front', side: 'Side', back: 'Back', face: 'Face' };

/** Player yaw and camera framing per angle. Side 1 faces -Z, toward the camera. */
const VIEW: Record<Angle, { yaw: number; distance: number; height: number; target: number }> = {
  front: { yaw: -0.4, distance: 4.4, height: 1.2, target: 0.95 },
  side: { yaw: -Math.PI / 2, distance: 4.4, height: 1.2, target: 0.95 },
  back: { yaw: Math.PI, distance: 4.4, height: 1.25, target: 0.95 },
  face: { yaw: -0.25, distance: 1.45, height: 1.6, target: 1.5 },
};

function Rig(props: {
  color: string;
  avatar: Avatar;
  angle: Angle;
  drag: React.MutableRefObject<number>;
}): React.ReactElement {
  const group = useRef<THREE.Group>(null);
  const { camera } = useThree();
  const look = useRef(new THREE.Vector3(0, 0.95, 0));
  const yaw = useRef(VIEW.front.yaw);

  useFrame((_, rawDelta) => {
    const k = 1 - Math.exp(-8 * Math.min(rawDelta, 0.1));
    const v = VIEW[props.angle];
    // Ease the camera and the turn toward the chosen angle.
    camera.position.lerp(new THREE.Vector3(0, v.height, -v.distance), k);
    look.current.lerp(new THREE.Vector3(0, v.target, 0), k);
    camera.lookAt(look.current);
    yaw.current += (v.yaw + props.drag.current - yaw.current) * k;
    if (group.current) group.current.rotation.y = yaw.current;
  });

  return (
    <>
      <ambientLight intensity={0.75} color="#dbe8f5" />
      <directionalLight position={[-3, 5, -4]} intensity={2.2} />
      <directionalLight position={[3, 2, 3]} intensity={0.6} color="#9ec5ff" />
      <group ref={group}>
        <Player color={props.color} avatar={props.avatar} side={1} />
      </group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.001, 0]}>
        <circleGeometry args={[0.9, 40]} />
        <meshStandardMaterial color="#1d4fa0" roughness={0.95} />
      </mesh>
    </>
  );
}

export function AvatarPreview(props: {
  color: string;
  avatar: Avatar;
  className?: string;
  /** Start on this angle. */
  initial?: Angle;
}): React.ReactElement {
  const [angle, setAngle] = useState<Angle>(props.initial ?? 'front');
  const drag = useRef(0);
  const start = useRef<{ x: number; drag: number } | null>(null);

  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if ((event.target as HTMLElement).closest('button')) return;
    start.current = { x: event.clientX, drag: drag.current };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (start.current) drag.current = start.current.drag + (event.clientX - start.current.x) * 0.012;
  };
  const onPointerUp = () => {
    start.current = null;
  };

  return (
    <div
      className={`avatar-preview ${props.className ?? ''}`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
    >
      <Canvas
        camera={{ fov: 30, position: [0, 1.2, -4.4], near: 0.05, far: 30 }}
        gl={{ toneMapping: THREE.NoToneMapping, antialias: true }}
        dpr={[1, 2]}
      >
        <Suspense fallback={null}>
          <Rig color={props.color} avatar={props.avatar} angle={angle} drag={drag} />
        </Suspense>
      </Canvas>
      <div className="avatar-angles" role="group" aria-label="Camera angle">
        {ANGLES.map((a) => (
          <button
            key={a}
            type="button"
            className={a === angle ? 'cr-chip is-on' : 'cr-chip'}
            aria-pressed={a === angle}
            onClick={() => {
              drag.current = 0;
              setAngle(a);
            }}
          >
            {ANGLE_LABELS[a]}
          </button>
        ))}
      </div>
      <span className="avatar-hint">Drag to turn</span>
    </div>
  );
}
