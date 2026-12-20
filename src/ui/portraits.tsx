/**
 * Portraits of players, rendered from the real in-game model.
 *
 * The menus show many players at once (the collection has 24), and one live
 * WebGL canvas per card would exhaust the browser's contexts. Instead, one
 * hidden canvas, the studio, renders a queue of portraits one at a time into
 * images, which every card then shows as a plain <img>. A portrait is cached
 * by its look, so each one is rendered once per visit.
 *
 * Mount <PortraitStudio /> once near the root; call usePortrait anywhere.
 */

import { Suspense, useEffect, useRef } from 'react';
import type React from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';

import type { Avatar } from '../game/avatar';
import { Player } from '../scene/Actors';
import { activeJob, finishJob, studioAwake, usePortrait, useStudioVersion } from './portraitStore';
import type { Framing, Job } from './portraitStore';

/** An <img> of a player, with a soft placeholder while it renders. */
export function Portrait(props: {
  color: string;
  avatar: Avatar;
  framing?: Framing;
  alt?: string;
  className?: string;
  /** Show only a dark silhouette (a locked player). */
  silhouette?: boolean;
}): React.ReactElement {
  const url = usePortrait(props.color, props.avatar, props.framing ?? 'bust');
  const className = `portrait ${props.silhouette ? 'portrait-locked' : ''} ${props.className ?? ''}`;
  if (!url) return <span className={`${className} portrait-loading`} role="img" aria-label={props.alt ?? ''} />;
  return <img src={url} alt={props.alt ?? ''} className={className} draggable={false} />;
}

/** One canvas size for every portrait, so the canvas never resizes mid-queue. */
const SIZE: [number, number] = [240, 320];

const FRAMING: Record<Framing, { position: [number, number, number]; target: [number, number, number]; fov: number }> = {
  bust: { position: [0, 1.56, -1.9], target: [0, 1.42, 0], fov: 30 },
  full: { position: [0, 1.0, -4.6], target: [0, 0.9, 0], fov: 30 },
};

/** Frames the model gets, once it has loaded, to settle into its idle pose. */
const SETTLE_FRAMES = 12;

function Shot(props: { job: Job; onDone: (url: string) => void }): React.ReactElement {
  const { gl, scene, camera, size } = useThree();
  const group = useRef<THREE.Group>(null);
  const frames = useRef(0);
  const done = useRef(false);
  const f = FRAMING[props.job.framing];

  useEffect(() => {
    const cam = camera as THREE.PerspectiveCamera;
    cam.position.set(...f.position);
    cam.fov = f.fov;
    cam.aspect = size.width / size.height;
    cam.updateProjectionMatrix();
    cam.lookAt(...f.target);
  }, [camera, f, size]);

  useFrame(() => {
    if (done.current) return;
    // The model streams in behind its own Suspense: only count frames once
    // its skeleton is in the scene, or the capture can catch it before the
    // first animation update has posed it (a T-pose).
    if (!group.current?.getObjectByName('head')) return;
    frames.current += 1;
    if (frames.current < SETTLE_FRAMES) return;
    done.current = true;
    gl.render(scene, camera);
    props.onDone(gl.domElement.toDataURL('image/webp', 0.9));
  });

  return (
    <group ref={group} rotation={[0, -0.32, 0]}>
      <Player color={props.job.color} avatar={props.job.avatar} side={1} />
    </group>
  );
}

export function PortraitStudio(): React.ReactElement | null {
  useStudioVersion();
  const job = activeJob();
  // The canvas stays alive for a moment between jobs, so a burst of requests
  // does not create and destroy WebGL contexts over and over.
  if (!studioAwake()) return null;
  const [w, h] = SIZE;

  return (
    <div className="portrait-studio" aria-hidden="true" style={{ width: w, height: h }}>
      <Canvas
        dpr={2}
        gl={{ preserveDrawingBuffer: true, alpha: true, antialias: true, toneMapping: THREE.NoToneMapping }}
        camera={{ fov: 30, near: 0.1, far: 30, position: [0, 1.5, -2] }}
        frameloop="always"
      >
        <ambientLight intensity={0.8} color="#dbe8f5" />
        <directionalLight position={[-3, 5, -4]} intensity={2.2} />
        <directionalLight position={[3, 2, 3]} intensity={0.7} color="#9ec5ff" />
        {job ? (
          <Suspense fallback={null}>
            <Shot key={job.key} job={job} onDone={finishJob} />
          </Suspense>
        ) : null}
      </Canvas>
    </div>
  );
}
