/**
 * The cutscene sets: five rooms built from simple shapes (your home, the
 * sports shop, the press room, the agent's office, the gala lounge) and the
 * three real venues, reused from the match scene.
 *
 * Stage space: the cast stands around the origin facing -Z, the camera sits
 * on -Z looking +Z, and each room's back wall is at +Z behind the cast.
 */

/// <reference types="@react-three/fiber" />

import { useMemo } from 'react';
import type React from 'react';
import * as THREE from 'three';

import { Court } from '../../scene/Court';
import type { Venue } from '../../game/venues';
import type { SetId } from '../../story/types';

const COURT_VENUE: Partial<Record<SetId, Venue>> = {
  'court-solano': 'beach',
  'court-paris': 'paris',
  'court-sydney': 'sydney',
};

/** Planes are built facing +Z; anything flat on the back wall turns round to the camera. */
const FACE_CAMERA: [number, number, number] = [0, Math.PI, 0];

/** A canvas texture with text, for signs and the sponsor board. */
function useTextTexture(draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void, w: number, h: number) {
  return useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (ctx) draw(ctx, w, h);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
    // The drawing is fixed per set.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [w, h]);
}

function Box(props: { p: [number, number, number]; s: [number, number, number]; c: string; e?: number; r?: number }) {
  return (
    <mesh position={props.p} castShadow receiveShadow>
      <boxGeometry args={props.s} />
      <meshStandardMaterial
        color={props.c}
        roughness={props.r ?? 0.8}
        emissive={props.e ? props.c : '#000000'}
        emissiveIntensity={props.e ?? 0}
      />
    </mesh>
  );
}

function Floor(props: { color: string; size?: [number, number] }) {
  const [w, d] = props.size ?? [16, 12];
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
      <planeGeometry args={[w, d]} />
      <meshStandardMaterial color={props.color} roughness={0.9} />
    </mesh>
  );
}

function Wall(props: { z?: number; color: string; height?: number; width?: number }) {
  const h = props.height ?? 4.2;
  return (
    <mesh position={[0, h / 2, props.z ?? 2.6]} receiveShadow>
      <planeGeometry args={[props.width ?? 16, h]} />
      <meshStandardMaterial color={props.color} roughness={0.95} side={THREE.DoubleSide} />
    </mesh>
  );
}

function KeyLights(props: { warm?: boolean; dim?: boolean }) {
  const k = props.dim ? 0.6 : 1;
  return (
    <>
      <ambientLight intensity={0.55 * k} color={props.warm ? '#ffe9d2' : '#e2ecf8'} />
      <directionalLight
        position={[-3, 5, -5]}
        intensity={1.7 * k}
        color={props.warm ? '#fff1dc' : '#ffffff'}
        castShadow
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
      />
      <directionalLight position={[4, 3, 3]} intensity={0.6 * k} color="#9ec5ff" />
    </>
  );
}

// --- Rooms -----------------------------------------------------------------------------

function Trophy(props: { x: number }) {
  return (
    <group position={[props.x, 1.47, 2.45]}>
      <mesh position={[0, 0.03, 0]}>
        <cylinderGeometry args={[0.06, 0.07, 0.06, 12]} />
        <meshStandardMaterial color="#3a2a1a" />
      </mesh>
      <mesh position={[0, 0.16, 0]}>
        <cylinderGeometry args={[0.07, 0.02, 0.2, 14]} />
        <meshStandardMaterial color="#f0b429" metalness={0.7} roughness={0.25} />
      </mesh>
    </group>
  );
}

function Home(props: { night?: boolean; trophies: number }) {
  const n = Math.min(6, props.trophies);
  return (
    <>
      <color attach="background" args={[props.night ? '#141a26' : '#d8cdb8']} />
      <KeyLights warm dim={props.night} />
      <pointLight position={[2.6, 2.2, 1.4]} intensity={props.night ? 6 : 2} distance={7} color="#ffcf8a" />
      <Floor color="#a8744a" />
      <Wall color="#efe3cf" />
      {/* Window */}
      <mesh position={[-2.1, 1.9, 2.59]} rotation={FACE_CAMERA}>
        <planeGeometry args={[2.2, 1.4]} />
        <meshBasicMaterial color={props.night ? '#1c2c4e' : '#a9dcff'} />
      </mesh>
      <Box p={[-2.1, 1.9, 2.56]} s={[2.36, 0.08, 0.06]} c="#f4f7fa" />
      <Box p={[-2.1, 1.19, 2.56]} s={[2.36, 0.08, 0.08]} c="#f4f7fa" />
      <Box p={[-2.1, 2.61, 2.56]} s={[2.36, 0.08, 0.06]} c="#f4f7fa" />
      {/* Trophy shelf: one cup for every title you have won. */}
      <Box p={[0.9, 1.44, 2.45]} s={[1.9, 0.06, 0.3]} c="#6b4423" />
      {Array.from({ length: n }, (_, i) => (
        <Trophy key={i} x={0.1 + i * 0.32} />
      ))}
      {/* Poster */}
      <mesh position={[2.9, 2.3, 2.58]} rotation={FACE_CAMERA}>
        <planeGeometry args={[0.9, 1.2]} />
        <meshStandardMaterial color="#e8503a" />
      </mesh>
      <mesh position={[2.9, 2.3, 2.575]} rotation={FACE_CAMERA}>
        <circleGeometry args={[0.26, 24]} />
        <meshStandardMaterial color="#c8f24a" />
      </mesh>
      {/* Sofa */}
      <Box p={[2.5, 0.25, 1.9]} s={[2.3, 0.5, 0.9]} c="#3d5a80" />
      <Box p={[2.5, 0.7, 2.3]} s={[2.3, 0.6, 0.2]} c="#34506f" />
      {/* Lamp */}
      <mesh position={[3.9, 0.8, 1.9]}>
        <cylinderGeometry args={[0.03, 0.03, 1.6, 8]} />
        <meshStandardMaterial color="#22262e" />
      </mesh>
      <mesh position={[3.9, 1.7, 1.9]}>
        <coneGeometry args={[0.28, 0.32, 16, 1, true]} />
        <meshStandardMaterial
          color="#ffe0a8"
          emissive="#ffcf8a"
          emissiveIntensity={props.night ? 0.9 : 0.3}
          side={THREE.DoubleSide}
        />
      </mesh>
      {/* Rug and a racket bag */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.006, 0.2]} receiveShadow>
        <circleGeometry args={[2, 40]} />
        <meshStandardMaterial color="#b4513a" roughness={1} />
      </mesh>
      <Box p={[-3.2, 0.16, 1.6]} s={[1.0, 0.32, 0.36]} c="#e8503a" />
    </>
  );
}

function Store() {
  const sign = useTextTexture(
    (ctx, w, h) => {
      ctx.fillStyle = '#ff8a1f';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#1c2230';
      ctx.font = 'bold 84px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('ORTIZ SPORTS', w / 2, h / 2 + 4);
    },
    1024,
    160,
  );
  const boxes = ['#e8503a', '#2f7fe8', '#37b46b', '#f0b429', '#9b51e0', '#14b8b0', '#f4f7fa', '#1c2230'];
  return (
    <>
      <color attach="background" args={['#e9e4da']} />
      <KeyLights />
      <pointLight position={[0, 3.2, 0.5]} intensity={3} distance={8} />
      <Floor color="#cfd4da" />
      <Wall color="#f4efe6" />
      <mesh position={[0, 3.35, 2.58]} rotation={FACE_CAMERA}>
        <planeGeometry args={[4.2, 0.66]} />
        <meshBasicMaterial map={sign} />
      </mesh>
      {/* Shoe-box shelves */}
      {[0.5, 1.15, 1.8].map((y, row) => (
        <group key={y}>
          <Box p={[-2.6, y - 0.05, 2.35]} s={[2.6, 0.05, 0.45]} c="#8a94a6" />
          {Array.from({ length: 6 }, (_, i) => (
            <Box
              key={i}
              p={[-3.6 + i * 0.4, y + 0.12, 2.35]}
              s={[0.34, 0.26, 0.4]}
              c={boxes[(i + row * 3) % boxes.length]}
            />
          ))}
        </group>
      ))}
      {/* Rackets on the wall */}
      {[0.6, 1.3, 2.0, 2.7, 3.4].map((x, i) => (
        <group key={x} position={[x, 1.9, 2.55]} rotation={[0, 0, 0.12 * (i % 2 ? 1 : -1)]}>
          <mesh position={[0, 0.3, 0]}>
            <torusGeometry args={[0.2, 0.025, 8, 28]} />
            <meshStandardMaterial color={boxes[i]} />
          </mesh>
          <mesh position={[0, -0.14, 0]}>
            <cylinderGeometry args={[0.02, 0.03, 0.5, 8]} />
            <meshStandardMaterial color="#22262e" />
          </mesh>
        </group>
      ))}
      {/* Counter */}
      <Box p={[3.1, 0.5, 1.2]} s={[1.6, 1.0, 0.7]} c="#1c2230" />
      <Box p={[3.1, 1.02, 1.2]} s={[1.7, 0.05, 0.8]} c="#ff8a1f" />
    </>
  );
}

/** Fictional sponsors, on the press board. */
const SPONSORS = ['THE BASELINE', 'VOLT', 'NORTHLINE', 'SOLARIS', 'APEX STRINGS', 'KINETIC'];

function Press() {
  const board = useTextTexture(
    (ctx, w, h) => {
      ctx.fillStyle = '#16213a';
      ctx.fillRect(0, 0, w, h);
      const cols = 4;
      const rows = 3;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const name = SPONSORS[(r * cols + c + r) % SPONSORS.length];
          ctx.fillStyle = (r + c) % 2 ? '#c8f24a' : '#f4f7fa';
          ctx.font = `bold ${name.length > 8 ? 46 : 60}px system-ui, sans-serif`;
          ctx.fillText(name, ((c + 0.5) * w) / cols, ((r + 0.5) * h) / rows);
        }
      }
    },
    1600,
    720,
  );
  return (
    <>
      <color attach="background" args={['#0d1322']} />
      <KeyLights />
      <spotLight position={[0, 4, -3]} angle={0.7} penumbra={0.6} intensity={30} distance={14} />
      <Floor color="#202838" />
      <mesh position={[0, 1.75, 2.6]} rotation={FACE_CAMERA}>
        <planeGeometry args={[7.8, 3.5]} />
        <meshStandardMaterial map={board} roughness={0.7} />
      </mesh>
      {/* Light stands */}
      {[-3.6, 3.6].map((x) => (
        <group key={x} position={[x, 0, 0.8]}>
          <mesh position={[0, 1.1, 0]}>
            <cylinderGeometry args={[0.03, 0.03, 2.2, 8]} />
            <meshStandardMaterial color="#22262e" />
          </mesh>
          <Box p={[0, 2.3, 0]} s={[0.5, 0.4, 0.3]} c="#f4f7fa" e={0.6} />
        </group>
      ))}
    </>
  );
}

function Office() {
  const skyline = useMemo(() => {
    const out: { x: number; h: number; w: number; z: number; c: string }[] = [];
    // A fixed skyline: the same "random" heights every time.
    const rnd = (i: number, k: number) => {
      const v = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453;
      return v - Math.floor(v);
    };
    for (let i = 0; i < 26; i++) {
      out.push({
        x: -26 + i * 2.1 + rnd(i, 1),
        h: 6 + rnd(i, 2) * 18,
        w: 1.4 + rnd(i, 3) * 1.2,
        z: 22 + rnd(i, 4) * 12,
        c: rnd(i, 5) > 0.5 ? '#5b7193' : '#6f86a8',
      });
    }
    return out;
  }, []);
  return (
    <>
      <color attach="background" args={['#a9cdee']} />
      <KeyLights />
      <Floor color="#d4dae2" size={[16, 10]} />
      {/* Glass wall with a frame, the city beyond */}
      <mesh position={[0, 2.1, 2.6]} rotation={FACE_CAMERA}>
        <planeGeometry args={[16, 4.2]} />
        <meshStandardMaterial color="#cfe6ff" transparent opacity={0.18} roughness={0.05} metalness={0.2} />
      </mesh>
      {[-4.5, -1.5, 1.5, 4.5].map((x) => (
        <Box key={x} p={[x, 2.1, 2.6]} s={[0.08, 4.2, 0.08]} c="#22262e" />
      ))}
      {skyline.map((b, i) => (
        <mesh key={i} position={[b.x, b.h / 2 - 4, b.z]}>
          <boxGeometry args={[b.w, b.h, b.w]} />
          <meshBasicMaterial color={b.c} />
        </mesh>
      ))}
      {/* Desk, plant, a glass of very expensive water */}
      <Box p={[2.4, 0.74, 1.7]} s={[2.0, 0.06, 0.9]} c="#f4f7fa" r={0.3} />
      <Box p={[1.6, 0.37, 1.7]} s={[0.06, 0.74, 0.8]} c="#22262e" />
      <Box p={[3.2, 0.37, 1.7]} s={[0.06, 0.74, 0.8]} c="#22262e" />
      <mesh position={[-3.2, 0.3, 1.9]}>
        <cylinderGeometry args={[0.28, 0.22, 0.6, 16]} />
        <meshStandardMaterial color="#e9e4da" />
      </mesh>
      <mesh position={[-3.2, 1.05, 1.9]}>
        <sphereGeometry args={[0.55, 16, 12]} />
        <meshStandardMaterial color="#37b46b" roughness={1} />
      </mesh>
      <mesh position={[2.0, 0.86, 1.6]}>
        <cylinderGeometry args={[0.05, 0.05, 0.18, 12]} />
        <meshStandardMaterial color="#9fd3ff" transparent opacity={0.6} />
      </mesh>
    </>
  );
}

function Lounge() {
  return (
    <>
      <color attach="background" args={['#120c08']} />
      <ambientLight intensity={0.4} color="#ffd9a8" />
      <directionalLight position={[-3, 5, -5]} intensity={1.4} color="#ffe6c4" castShadow />
      <pointLight position={[-2.2, 3.0, 1.4]} intensity={8} distance={8} color="#ffcf8a" />
      <pointLight position={[2.2, 3.0, 1.4]} intensity={8} distance={8} color="#ffcf8a" />
      <Floor color="#3a2618" />
      <Wall color="#3b2a22" />
      {[-4.2, -2.8, -1.4, 0, 1.4, 2.8, 4.2].map((x) => (
        <Box key={x} p={[x, 2.1, 2.57]} s={[0.07, 4.2, 0.04]} c="#f0b429" e={0.35} r={0.3} />
      ))}
      {/* Chandeliers */}
      {[-2.2, 2.2].map((x) => (
        <group key={x} position={[x, 3.2, 1.4]}>
          {Array.from({ length: 10 }, (_, i) => (
            <mesh
              key={i}
              position={[Math.cos(i * 0.63) * 0.45, -Math.abs(Math.sin(i * 1.7)) * 0.3, Math.sin(i * 0.63) * 0.45]}
            >
              <sphereGeometry args={[0.07, 10, 8]} />
              <meshStandardMaterial color="#fff4d6" emissive="#ffe2a0" emissiveIntensity={1.2} />
            </mesh>
          ))}
        </group>
      ))}
      {/* Tables behind the cast */}
      {[-3.4, 3.4].map((x) => (
        <group key={x} position={[x, 0, 1.9]}>
          <mesh position={[0, 0.38, 0]} castShadow>
            <cylinderGeometry args={[0.55, 0.55, 0.76, 24]} />
            <meshStandardMaterial color="#f4efe6" />
          </mesh>
          <mesh position={[0, 0.9, 0]}>
            <cylinderGeometry args={[0.05, 0.03, 0.26, 10]} />
            <meshStandardMaterial color="#f0b429" emissive="#f0b429" emissiveIntensity={0.4} />
          </mesh>
        </group>
      ))}
    </>
  );
}

export function SetPiece(props: { set: SetId; night?: boolean; trophies: number }): React.ReactElement {
  const venue = COURT_VENUE[props.set];
  // The real venue, as in a match, seen from the near side.
  if (venue) return <Court venue={venue} side={0} />;
  switch (props.set) {
    case 'home':
      return <Home night={props.night} trophies={props.trophies} />;
    case 'store':
      return <Store />;
    case 'press':
      return <Press />;
    case 'office':
      return <Office />;
    default:
      return <Lounge />;
  }
}
