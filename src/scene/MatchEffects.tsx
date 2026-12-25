/**
 * Match effects: the ball's trail, dust and sparks where it lands and is
 * struck, and confetti for the winner. Everything is a fixed pool of instances
 * written once per frame; nothing is created during a rally.
 */

import { useEffect, useMemo, useRef } from 'react';
import type React from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

import type { Surface } from '../game/rules';
import type { GameSnapshot } from '../game/types';
import { clearFx, takeFx } from './fx';

const TRAIL = 14;
const BITS = 90;
const RINGS = 6;
const CONFETTI = 260;

const DUST: Record<Surface, string> = { hard: '#dfe8f5', clay: '#d98a5a', grass: '#b9d98a' };
const CONFETTI_COLORS = ['#c8f24a', '#2f7fe8', '#ffffff', '#ff8a1f', '#f0b429'];

type Bit = { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; span: number; size: number };
type Ring = { x: number; z: number; life: number; size: number };

const dummy = new THREE.Object3D();
const color = new THREE.Color();
const rand = (a: number, b: number) => a + Math.random() * (b - a);

function hide(mesh: THREE.InstancedMesh, i: number): void {
  dummy.position.set(0, -50, 0);
  dummy.rotation.set(0, 0, 0);
  dummy.scale.setScalar(0);
  dummy.updateMatrix();
  mesh.setMatrixAt(i, dummy.matrix);
}

export function MatchEffects(props: { snapshot: () => GameSnapshot; surface: Surface }): React.ReactElement {
  const trail = useRef<THREE.InstancedMesh>(null);
  const bits = useRef<THREE.InstancedMesh>(null);
  const rings = useRef<THREE.InstancedMesh>(null);

  const state = useMemo(
    () => ({
      path: [] as THREE.Vector3[],
      bits: Array.from({ length: BITS }, (): Bit => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, span: 1, size: 0 })),
      nextBit: 0,
      rings: Array.from({ length: RINGS }, (): Ring => ({ x: 0, z: 0, life: 0, size: 1 })),
      nextRing: 0,
    }),
    [],
  );

  useEffect(() => {
    clearFx();
    for (const ref of [trail, bits, rings]) {
      const mesh = ref.current;
      if (!mesh) continue;
      for (let i = 0; i < mesh.count; i++) {
        hide(mesh, i);
        if (mesh === bits.current) mesh.setColorAt(i, color.set('#ffffff'));
      }
      mesh.instanceMatrix.needsUpdate = true;
    }
    return clearFx;
  }, []);

  useFrame((_, raw) => {
    const dt = Math.min(raw, 0.05);
    const s = state;
    const snapshot = props.snapshot();

    const spawn = (x: number, y: number, z: number, speed: number, up: number, size: number, tint: string) => {
      const b = s.bits[s.nextBit];
      const a = rand(0, Math.PI * 2);
      const v = rand(0.3, 1) * speed;
      Object.assign(b, { x, y, z, vx: Math.cos(a) * v, vy: rand(0.3, 1) * up, vz: Math.sin(a) * v, span: rand(0.25, 0.5), size });
      b.life = b.span;
      bits.current?.setColorAt(s.nextBit, color.set(tint));
      s.nextBit = (s.nextBit + 1) % BITS;
    };

    for (let fx = takeFx(); fx; fx = takeFx()) {
      if (fx.kind === 'bounce') {
        const n = props.surface === 'clay' ? 12 : 6;
        for (let i = 0; i < n; i++) spawn(fx.x, 0.04, fx.z, 1.5, 1.4, props.surface === 'clay' ? 0.075 : 0.05, DUST[props.surface]);
        Object.assign(s.rings[s.nextRing], { x: fx.x, z: fx.z, life: 0.4, size: 0.8 });
        s.nextRing = (s.nextRing + 1) % RINGS;
      } else {
        const n = fx.perfect ? 16 : 4 + Math.round(fx.power * 5);
        for (let i = 0; i < n; i++) spawn(fx.x, fx.y, fx.z, fx.perfect ? 4 : 2, fx.perfect ? 3 : 1.4, 0.05, fx.perfect ? '#c8f24a' : '#ffffff');
      }
    }

    if (bits.current) {
      s.bits.forEach((b, i) => {
        if (b.life <= 0) return;
        b.life -= dt;
        if (b.life <= 0) {
          hide(bits.current as THREE.InstancedMesh, i);
          return;
        }
        b.vy -= 7 * dt;
        b.x += b.vx * dt;
        b.y = Math.max(0.02, b.y + b.vy * dt);
        b.z += b.vz * dt;
        dummy.position.set(b.x, b.y, b.z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.setScalar(b.size * (b.life / b.span));
        dummy.updateMatrix();
        bits.current?.setMatrixAt(i, dummy.matrix);
      });
      bits.current.instanceMatrix.needsUpdate = true;
      if (bits.current.instanceColor) bits.current.instanceColor.needsUpdate = true;
    }

    if (rings.current) {
      s.rings.forEach((r, i) => {
        if (r.life <= 0) return;
        r.life -= dt;
        if (r.life <= 0) {
          hide(rings.current as THREE.InstancedMesh, i);
          return;
        }
        dummy.position.set(r.x, 0.025, r.z);
        dummy.rotation.set(-Math.PI / 2, 0, 0);
        dummy.scale.setScalar(r.size * (1 - r.life / 0.4) + 0.12);
        dummy.updateMatrix();
        rings.current?.setMatrixAt(i, dummy.matrix);
      });
      rings.current.instanceMatrix.needsUpdate = true;
    }

    if (trail.current) {
      const ball = snapshot.ball;
      const fast = Math.hypot(ball.velocity.x, ball.velocity.y, ball.velocity.z);
      const live = snapshot.match.phase === 'rally' && !ball.dead && fast > 9;
      if (live) {
        const last = s.path[0];
        // A jump is a new point or a network correction, not a flight.
        if (last && last.distanceTo(dummy.position.set(ball.position.x, ball.position.y, ball.position.z)) > 3) s.path.length = 0;
        const v = s.path.length >= TRAIL ? (s.path.pop() as THREE.Vector3) : new THREE.Vector3();
        s.path.unshift(v.set(ball.position.x, ball.position.y, ball.position.z));
      } else if (s.path.length) s.path.pop();
      const strength = THREE.MathUtils.clamp((fast - 9) / 16, 0.35, 1);
      for (let i = 0; i < TRAIL; i++) {
        const p = s.path[i];
        if (!p || i === 0) {
          hide(trail.current, i);
          continue;
        }
        dummy.position.copy(p);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.setScalar(0.11 * strength * (1 - i / TRAIL));
        dummy.updateMatrix();
        trail.current.setMatrixAt(i, dummy.matrix);
      }
      trail.current.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <>
      <instancedMesh ref={trail} args={[undefined, undefined, TRAIL]} frustumCulled={false}>
        <sphereGeometry args={[1, 8, 6]} />
        <meshBasicMaterial color="#eaff7a" transparent opacity={0.4} depthWrite={false} toneMapped={false} />
      </instancedMesh>
      <instancedMesh ref={bits} args={[undefined, undefined, BITS]} frustumCulled={false}>
        <icosahedronGeometry args={[1, 0]} />
        <meshBasicMaterial transparent opacity={0.85} depthWrite={false} toneMapped={false} />
      </instancedMesh>
      <instancedMesh ref={rings} args={[undefined, undefined, RINGS]} frustumCulled={false}>
        <ringGeometry args={[0.42, 0.5, 28]} />
        <meshBasicMaterial color="#ffffff" transparent opacity={0.4} depthWrite={false} toneMapped={false} />
      </instancedMesh>
    </>
  );
}

/** Confetti falling around a point on the court, for as long as it is mounted. */
export function Confetti(props: { x: number; z: number }): React.ReactElement {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const pieces = useMemo(
    () =>
      Array.from({ length: CONFETTI }, () => ({
        x: rand(-6, 6), y: rand(1.5, 11), z: rand(-5, 5), fall: rand(1.1, 2.2), sway: rand(0, 6), spin: rand(2, 6),
      })),
    [],
  );
  useEffect(() => {
    pieces.forEach((_, i) => mesh.current?.setColorAt(i, color.set(CONFETTI_COLORS[i % CONFETTI_COLORS.length])));
    if (mesh.current?.instanceColor) mesh.current.instanceColor.needsUpdate = true;
  }, [pieces]);
  useFrame((clock, raw) => {
    const dt = Math.min(raw, 0.05);
    const t = clock.clock.elapsedTime;
    if (!mesh.current) return;
    pieces.forEach((p, i) => {
      p.y -= p.fall * dt;
      if (p.y < 0) p.y = 9;
      dummy.position.set(props.x + p.x + Math.sin(t + p.sway) * 0.4, p.y, props.z + p.z);
      dummy.rotation.set(t * p.spin, p.sway, t * p.spin * 0.6);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      mesh.current?.setMatrixAt(i, dummy.matrix);
    });
    mesh.current.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, CONFETTI]} frustumCulled={false}>
      <planeGeometry args={[0.1, 0.06]} />
      <meshBasicMaterial side={THREE.DoubleSide} toneMapped={false} />
    </instancedMesh>
  );
}

/** The winner's cup on its plinth, turning slowly. */
export function WinnersCup(props: { x: number; z: number }): React.ReactElement {
  const cup = useRef<THREE.Group>(null);
  useFrame((_, dt) => {
    if (cup.current) cup.current.rotation.y += dt * 0.6;
  });
  const gold = <meshStandardMaterial color="#f0b429" emissive="#7a5200" emissiveIntensity={0.45} metalness={0.5} roughness={0.25} />;
  return (
    <group position={[props.x, 0, props.z]}>
      <mesh position={[0, 0.45, 0]} castShadow>
        <boxGeometry args={[0.5, 0.9, 0.5]} />
        <meshStandardMaterial color="#131c2d" roughness={0.6} />
      </mesh>
      <group ref={cup} position={[0, 0.9, 0]}>
        <mesh position={[0, 0.04, 0]} castShadow>
          <cylinderGeometry args={[0.13, 0.16, 0.08, 20]} />
          {gold}
        </mesh>
        <mesh position={[0, 0.14, 0]}>
          <cylinderGeometry args={[0.03, 0.05, 0.16, 12]} />
          {gold}
        </mesh>
        <mesh position={[0, 0.37, 0]} castShadow>
          <cylinderGeometry args={[0.2, 0.07, 0.34, 24]} />
          {gold}
        </mesh>
        {[-1, 1].map((s) => (
          <mesh key={s} position={[s * 0.2, 0.39, 0]}>
            <torusGeometry args={[0.09, 0.018, 8, 20]} />
            {gold}
          </mesh>
        ))}
      </group>
    </group>
  );
}
