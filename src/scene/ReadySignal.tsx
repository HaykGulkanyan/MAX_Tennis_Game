/**
 * Tells the app when a match can be seen: both players' models and the venue
 * have arrived, and the first frames are drawn. Until then the loading screen
 * covers the canvas.
 *
 * It waits by asking for the same files as the scene, so it cannot be ready
 * before them. The first frames matter as much as the files: that is when the
 * graphics card prepares every material, which takes seconds on a slow one.
 */

import { Component, Suspense, useRef } from 'react';
import type React from 'react';
import { useFrame } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';

import type { Character } from '../game/avatar';
import type { Venue } from '../game/venues';
import { useStore } from '../state/store';
import { DRACO_PATH } from './draco';
import { modelUrl, venueUrl } from './modelUrls';

const FRAMES = 4;

/** Reports once, after a few drawn frames. */
function Drawn(props: { onReady: () => void }): null {
  const frames = useRef(0);
  useFrame(() => {
    frames.current += 1;
    if (frames.current === FRAMES) props.onReady();
  });
  return null;
}

function Loaded(props: { players: [Character, Character]; venue: Venue; onReady: () => void }): React.ReactElement {
  useGLTF(modelUrl(props.players[0]), DRACO_PATH);
  useGLTF(modelUrl(props.players[1]), DRACO_PATH);
  useGLTF(venueUrl(props.venue), DRACO_PATH);
  return <Drawn onReady={props.onReady} />;
}

/** A file that fails must not leave the player on the loading screen forever. */
class FailedLoad extends Component<{ fallback: React.ReactNode; children: React.ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }
  render(): React.ReactNode {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

export function ReadySignal(props: { onReady: () => void }): React.ReactElement {
  const first = useStore((s) => s.profiles[0].avatar.character);
  const second = useStore((s) => s.profiles[1].avatar.character);
  const venue = useStore((s) => s.venue);
  return (
    <FailedLoad fallback={<Drawn onReady={props.onReady} />}>
      <Suspense fallback={null}>
        <Loaded players={[first, second]} venue={venue} onReady={props.onReady} />
      </Suspense>
    </FailedLoad>
  );
}
