/**
 * The stadium around the court: tiered stands on all four sides, an animated
 * crowd that cheers on every point, floodlight towers and an umpire's chair.
 *
 * Purely decorative. Nothing here takes part in the simulation; the ball never
 * collides with any of it. Only the crowd moves, driven by `crowdMood.ts`.
 *
 * Two constraints shaped the layout:
 *
 *  - Cameras. The broadcast camera sits at x = 13, 12m up, which is above the
 *    side stands, and its sight line to the near corner clears them by metres.
 *    The third-person camera trails up to 6.2m behind a player standing at the
 *    very back of the runoff. The end boards (and so the end stands behind
 *    them) are placed beyond that point by `Court.tsx`, so that camera never
 *    ends up behind the boards or inside the seating.
 *  - Cost. ~1,500 spectators would be ~6,000 meshes drawn one by one. They are
 *    three InstancedMeshes instead (bodies, heads, arms), so the whole crowd is
 *    three draw calls.
 */

/// <reference types="@react-three/fiber" />

import { useLayoutEffect, useMemo, useRef } from 'react'
import type React from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'

import { sampleExcitement } from './crowdMood'

import { COURT } from '../game/constants'
import { HEAD_Y, SHOULDER_Y, bodyGeometry, headGeometry } from './spectator'

/* ------------------------------------------------------------------ *
 * Layout
 * ------------------------------------------------------------------ */

type Props = {
  /** Inner half-extents of the perimeter boards, from the court. */
  readonly wallHalfX: number
  readonly wallHalfZ: number
  /** Alternating row colours, set by the venue. */
  readonly standColors: readonly [string, string]
}

/** Rows of seating in each stand. */
const ROWS = 8
/** Depth of one row, front to back. */
const ROW_DEPTH = 0.9
/** How much higher each row sits than the one in front of it. */
const ROW_RISE = 0.45
/** Height of the front row's step above the ground. */
const FRONT_STEP = 0.5
/** Walkway between the boards and the first row of the side stands. */
const SIDE_GAP = 1.0
/** Walkway behind the end boards (the boards themselves already sit far back). */
const END_GAP = 1.0
/** Spacing between spectators along a row. */
const SEAT_PITCH = 0.75
/** Share of seats that are filled. */
const OCCUPANCY = 0.86

const COLORS = {
  skin: ['#f1c9a5', '#d9a77e', '#b07a52', '#8a5a3b', '#5e3d29'],
  /** Bright, varied shirts so the crowd reads as people, not texture. */
  shirts: [
    '#f4f7fa', '#f4f7fa', '#e9e4d8', '#c9d3df', '#33415c', '#1f2937', '#4b5a72',
    '#d8473a', '#2f6fd0', '#3a9a63', '#e5ab36', '#7f59b8', '#e07a34', '#c44569', '#5aa9e6',
  ],
  pole: '#5b6878',
  lampHousing: '#2a323c',
  lamp: '#fff6d8',
  chair: '#2a5d8f',
  umpireShirt: '#f4f7fa',
} as const

/**
 * Seeded PRNG (mulberry32) so the crowd is identical on every load and on
 * both players' screens, instead of reshuffling each time the scene mounts.
 */
function seededRandom(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Same trick as the court: compute a static matrix once, then stop updating. */
function freezeTransform(object: THREE.Object3D | null): void {
  if (!object) return
  object.updateMatrix()
  object.matrixAutoUpdate = false
}

/** One step of a stand: a solid block from the ground up to the seat level. */
type Step = {
  position: [number, number, number]
  size: [number, number, number]
  color: string
}

/**
 * A spectator's seat: where they sit, and along which axis their row runs.
 * The row axis is the spectator's left-right, which is the way their arms
 * spread when they cheer.
 */
type Seat = { x: number; y: number; z: number; along: 'x' | 'z'; /** Turn that faces the court. */ yaw: number }

/**
 * Build the stepped stands and the seats on them.
 *
 * Side stands run along X = +/-, end stands along Z = +/-. Each end row is
 * widened in step with the side rows, so the four stands meet at the corners
 * as a stepped bowl instead of leaving open gaps.
 */
function buildStands(wallHalfX: number, wallHalfZ: number, colors: readonly [string, string]) {
  const sideStart = wallHalfX + SIDE_GAP
  const endStart = wallHalfZ + END_GAP
  const steps: Step[] = []
  const seats: Seat[] = []

  for (let row = 0; row < ROWS; row++) {
    const top = FRONT_STEP + row * ROW_RISE
    const color = row % 2 === 0 ? colors[0] : colors[1]
    const near = row * ROW_DEPTH
    const mid = near + ROW_DEPTH / 2

    // Side stands (+X and -X): span the length between the end stands.
    for (const sign of [-1, 1]) {
      steps.push({
        position: [sign * (sideStart + mid), top / 2, 0],
        size: [ROW_DEPTH, top, endStart * 2],
        color,
      })
      for (let z = -endStart + SEAT_PITCH / 2; z < endStart; z += SEAT_PITCH) {
        seats.push({ x: sign * (sideStart + mid + 0.1), y: top, z, along: 'z', yaw: -sign * (Math.PI / 2) })
      }
    }

    // End stands (+Z and -Z): widen with each row to close the corners.
    const halfWidth = sideStart + near + ROW_DEPTH
    for (const sign of [-1, 1]) {
      steps.push({
        position: [0, top / 2, sign * (endStart + mid)],
        size: [halfWidth * 2, top, ROW_DEPTH],
        color,
      })
      for (let x = -halfWidth + SEAT_PITCH / 2; x < halfWidth; x += SEAT_PITCH) {
        seats.push({ x, y: top, z: sign * (endStart + mid + 0.1), along: 'x', yaw: sign > 0 ? Math.PI : 0 })
      }
    }
  }

  const outerX = sideStart + ROWS * ROW_DEPTH
  const outerZ = endStart + ROWS * ROW_DEPTH
  return { steps, seats, outerX, outerZ }
}

/* ------------------------------------------------------------------ *
 * Crowd
 * ------------------------------------------------------------------ */

/** Arms: thin capsules, raised in a V when cheering. */
const ARM_RADIUS = 0.05
const ARM_LENGTH = 0.38
/** How far out from vertical the raised arms lean. */
const ARM_SPREAD = 0.45
/** Shoulder offset from the body's centre line, along the row. */
const SHOULDER_OFFSET = 0.16
/**
 * How far below "raised" a lowered arm sits. Far enough that the whole arm is
 * hidden inside the body, so a calm crowd shows no extra geometry.
 */
const ARM_TUCK = 0.5

/** Gentle idle sway, always running, so the stands never look frozen. */
const IDLE_BOB = 0.025
/** Height of a cheering jump at full excitement. */
const JUMP_HEIGHT = 0.3

/** Index of the Y translation inside a column-major 4x4 matrix. */
const TY = 13

/**
 * The crowd.
 *
 * Animation writes only the Y translation of each instance straight into the
 * instance matrix buffer: every spectator keeps their place, scale and arm
 * angle, and only bobs, jumps and raises their arms. That is a couple of float
 * writes per person per frame instead of rebuilding ~6,000 matrices, so the
 * animated crowd costs about what the static one did.
 */
function Crowd({ seats, stand }: { seats: Seat[]; stand: number }): React.ReactElement {
  const shapes = useMemo(() => ({ body: bodyGeometry(), head: headGeometry() }), [])
  const bodies = useRef<THREE.InstancedMesh>(null)
  const heads = useRef<THREE.InstancedMesh>(null)
  const arms = useRef<THREE.InstancedMesh>(null)

  // Decide who is in which seat once, from the fixed seed.
  const people = useMemo(() => {
    const random = seededRandom(20261014 + stand * 977)
    return seats
      .filter(() => random() < OCCUPANCY)
      .map((seat) => ({
        ...seat,
        // A little jitter so rows do not look machine-placed.
        jitterX: (random() - 0.5) * 0.12,
        jitterZ: (random() - 0.5) * 0.12,
        scale: 0.9 + random() * 0.2,
        shirt: COLORS.shirts[Math.floor(random() * COLORS.shirts.length)],
        skin: COLORS.skin[Math.floor(random() * COLORS.skin.length)],
        // Not everyone looks straight ahead.
        turn: seat.yaw + (random() - 0.5) * 0.35,
        glance: (random() - 0.5) * 0.7,
        // Each fan bounces at their own pace and phase, and some are more into
        // it than others, so a cheer ripples instead of moving in lockstep.
        phase: random() * Math.PI * 2,
        pace: 7 + random() * 4,
        enthusiasm: 0.35 + random() * 0.65,
      }))
  }, [seats, stand])

  /** Rest heights, so each frame can write absolute positions. */
  const rest = useMemo(() => {
    const body = new Float32Array(people.length)
    const head = new Float32Array(people.length)
    const arm = new Float32Array(people.length)
    people.forEach((person, i) => {
      const s = person.scale
      body[i] = person.y
      head[i] = person.y + HEAD_Y * s
      // Centre of a raised arm, just above the shoulder.
      arm[i] = person.y + SHOULDER_Y * s + (ARM_LENGTH / 2) * s
    })
    return { body, head, arm }
  }, [people])

  useLayoutEffect(() => {
    const body = bodies.current
    const head = heads.current
    const arm = arms.current
    if (!body || !head || !arm) return

    const matrix = new THREE.Matrix4()
    const rotation = new THREE.Matrix4()
    const color = new THREE.Color()

    people.forEach((person, i) => {
      const x = person.x + person.jitterX
      const z = person.z + person.jitterZ
      const s = person.scale

      matrix.makeScale(s, s, s).premultiply(rotation.makeRotationY(person.turn)).setPosition(x, rest.body[i], z)
      body.setMatrixAt(i, matrix)
      body.setColorAt(i, color.set(person.shirt))

      matrix.makeScale(s, s, s).premultiply(rotation.makeRotationY(person.turn + person.glance)).setPosition(x, rest.head[i], z)
      head.setMatrixAt(i, matrix)
      head.setColorAt(i, color.set(person.skin))

      // Two arms, leaning outward along the row in a V, starting tucked away.
      for (const side of [-1, 1]) {
        const lean = side * ARM_SPREAD
        if (person.along === 'x') rotation.makeRotationZ(-lean)
        else rotation.makeRotationX(lean)
        matrix.makeScale(s, s, s).premultiply(rotation)
        const offset = side * SHOULDER_OFFSET * s
        matrix.setPosition(
          x + (person.along === 'x' ? offset : 0),
          rest.arm[i] - ARM_TUCK * s,
          z + (person.along === 'z' ? offset : 0),
        )
        const index = i * 2 + (side < 0 ? 0 : 1)
        arm.setMatrixAt(index, matrix)
        arm.setColorAt(index, color.set(person.skin))
      }
    })

    for (const mesh of [body, head, arm]) {
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    }
  }, [people, rest])

  /** Whether the arms were left raised last frame, so calm frames can skip them. */
  const armsUp = useRef(false)

  useFrame((state, delta) => {
    const body = bodies.current
    const head = heads.current
    const arm = arms.current
    if (!body || !head || !arm) return

    const t = state.clock.elapsedTime
    const mood = sampleExcitement(stand === 0 ? delta : 0)
    const bodyM = body.instanceMatrix.array as Float32Array
    const headM = head.instanceMatrix.array as Float32Array
    const armM = arm.instanceMatrix.array as Float32Array
    const moveArms = mood > 0 || armsUp.current
    // Lowered arms are hidden inside the bodies: skip drawing them at all.
    arm.visible = moveArms

    for (let i = 0; i < people.length; i++) {
      const person = people[i]
      const s = person.scale
      const bob = IDLE_BOB * Math.sin(t * 1.3 + person.phase)
      // Bounce: only the upward half of the wave, so fans hop rather than sink.
      const hop = Math.max(0, Math.sin(t * person.pace + person.phase))
      const jump = mood * person.enthusiasm * JUMP_HEIGHT * hop
      const lift = bob + jump

      bodyM[i * 16 + TY] = rest.body[i] + lift
      headM[i * 16 + TY] = rest.head[i] + lift

      if (moveArms) {
        // 0 = tucked inside the body, 1 = fully raised.
        const raise = Math.min(1, mood * person.enthusiasm * 2.2)
        const y = rest.arm[i] - ARM_TUCK * s * (1 - raise) + lift
        armM[i * 32 + TY] = y
        armM[i * 32 + 16 + TY] = y
      }
    }

    body.instanceMatrix.needsUpdate = true
    head.instanceMatrix.needsUpdate = true
    if (moveArms) arm.instanceMatrix.needsUpdate = true
    armsUp.current = mood > 0
  })

  // Each stand is culled as a whole: its bounds are measured over all its people.
  return (
    <>
      <instancedMesh
        ref={bodies}
        args={[shapes.body, undefined, people.length]}
      >
        <meshLambertMaterial vertexColors />
      </instancedMesh>
      <instancedMesh
        ref={heads}
        args={[shapes.head, undefined, people.length]}
      >
        <meshLambertMaterial vertexColors />
      </instancedMesh>
      <instancedMesh
        ref={arms}
        args={[undefined, undefined, people.length * 2]}
      >
        <capsuleGeometry args={[ARM_RADIUS, ARM_LENGTH, 1, 5]} />
        <meshLambertMaterial />
      </instancedMesh>
    </>
  )
}

/* ------------------------------------------------------------------ *
 * Floodlights and umpire
 * ------------------------------------------------------------------ */

const POLE_HEIGHT = 17
const LAMP_SIZE: [number, number, number] = [3.2, 1.6, 0.4]

function Floodlight({ x, z }: { x: number; z: number }): React.ReactElement {
  // Turn the lamp bank to face the centre of the court.
  const yaw = Math.atan2(-x, -z)
  return (
    <group position={[x, 0, z]} rotation={[0, yaw, 0]} ref={freezeTransform}>
      <mesh position={[0, POLE_HEIGHT / 2, 0]} ref={freezeTransform}>
        <cylinderGeometry args={[0.18, 0.3, POLE_HEIGHT, 10]} />
        <meshStandardMaterial color={COLORS.pole} roughness={0.6} metalness={0.4} />
      </mesh>
      {/* Tilted down toward the court, as real stadium lights are. */}
      <group position={[0, POLE_HEIGHT, 0.3]} rotation={[0.45, 0, 0]} ref={freezeTransform}>
        <mesh ref={freezeTransform}>
          <boxGeometry args={LAMP_SIZE} />
          <meshStandardMaterial color={COLORS.lampHousing} roughness={0.7} metalness={0.3} />
        </mesh>
        {/* The glowing face. Emissive only: real lights here would cost a lot. */}
        <mesh position={[0, 0, LAMP_SIZE[2] / 2 + 0.01]} ref={freezeTransform}>
          <planeGeometry args={[LAMP_SIZE[0] - 0.3, LAMP_SIZE[1] - 0.3]} />
          <meshStandardMaterial
            color={COLORS.lamp}
            emissive={COLORS.lamp}
            emissiveIntensity={1.6}
            toneMapped={false}
          />
        </mesh>
      </group>
    </group>
  )
}

/**
 * Umpire's chair at the net, on the far sideline from the broadcast camera so
 * it frames the court instead of blocking it. Players can run "through" it;
 * there is no collision, but it sits at the edge of the runoff where play
 * rarely reaches.
 */
function UmpireChair({ x }: { x: number }): React.ReactElement {
  const seatY = 1.9
  const shapes = useMemo(() => ({ body: bodyGeometry(), head: headGeometry() }), [])
  /** Facing the court. */
  const yaw = x > 0 ? -Math.PI / 2 : Math.PI / 2
  return (
    <group position={[x, 0, 0]} ref={freezeTransform}>
      {[-0.35, 0.35].flatMap((dx) =>
        [-0.35, 0.35].map((dz) => (
          <mesh key={`${dx}${dz}`} position={[dx, seatY / 2, dz]} ref={freezeTransform}>
            <boxGeometry args={[0.08, seatY, 0.08]} />
            <meshStandardMaterial color={COLORS.chair} roughness={0.6} />
          </mesh>
        )),
      )}
      <mesh position={[0, seatY, 0]} ref={freezeTransform}>
        <boxGeometry args={[0.85, 0.1, 0.85]} />
        <meshStandardMaterial color={COLORS.chair} roughness={0.6} />
      </mesh>
      {/* Backrest on the side away from the court. */}
      <mesh position={[Math.sign(x) * 0.4, seatY + 0.4, 0]} ref={freezeTransform}>
        <boxGeometry args={[0.08, 0.8, 0.85]} />
        <meshStandardMaterial color={COLORS.chair} roughness={0.6} />
      </mesh>
      {/* The umpire. */}
      <mesh geometry={shapes.body} position={[0, seatY - 0.14, 0]} rotation={[0, yaw, 0]} castShadow ref={freezeTransform}>
        <meshLambertMaterial color={COLORS.umpireShirt} vertexColors />
      </mesh>
      <mesh geometry={shapes.head} position={[0, seatY - 0.14 + HEAD_Y, 0]} rotation={[0, yaw, 0]} ref={freezeTransform}>
        <meshLambertMaterial color={COLORS.skin[1]} vertexColors />
      </mesh>
    </group>
  )
}

/* ------------------------------------------------------------------ *
 * Stadium
 * ------------------------------------------------------------------ */

export function Stadium({ wallHalfX, wallHalfZ, standColors }: Props): React.ReactElement {
  const { steps, seats, outerX, outerZ } = useMemo(
    () => buildStands(wallHalfX, wallHalfZ, standColors),
    [wallHalfX, wallHalfZ, standColors],
  )

  // One crowd per stand, so the stands behind the camera are not drawn at all.
  const stands = useMemo(() => {
    const at = (seat: Seat) => (seat.along === 'z' ? (seat.x < 0 ? 0 : 1) : seat.z < 0 ? 2 : 3)
    return [0, 1, 2, 3].map((i) => seats.filter((seat) => at(seat) === i))
  }, [seats])

  return (
    <group>
      {steps.map((step, i) => (
        <mesh key={i} position={step.position} receiveShadow ref={freezeTransform}>
          <boxGeometry args={step.size} />
          <meshStandardMaterial color={step.color} roughness={0.95} metalness={0} />
        </mesh>
      ))}

      {stands.map((people, i) => (
        <Crowd key={i} seats={people} stand={i} />
      ))}

      {[-1, 1].flatMap((sx) =>
        [-1, 1].map((sz) => (
          <Floodlight key={`${sx}${sz}`} x={sx * (outerX + 1.5)} z={sz * (outerZ + 1.5)} />
        )),
      )}

      {/* The broadcast camera sits on +X, so the chair goes on -X. */}
      <UmpireChair x={-(COURT.halfWidth + COURT.runoffX + 0.6)} />
    </group>
  )
}
