/**
 * Static court scenery: surface, painted lines, net, the courtside boards and
 * the lights that everything else in the scene is lit by. The stands, crowd and
 * floodlights beyond the boards live in `Stadium.tsx`.
 *
 * Purely presentational. No state, no store access, no props, so React never
 * re-renders it after mount and three.js can treat every mesh here as static.
 *
 * World axes: X = sideline to sideline, Y = up, Z = baseline to baseline. The
 * net sits at Z = 0; side 0 defends -Z and side 1 defends +Z.
 */

/*
 * Loads the @react-three/fiber module augmentation that registers the three.js
 * elements (mesh, boxGeometry, ...) on JSX.IntrinsicElements. A triple-slash
 * reference rather than an import because nothing here needs a binding from
 * the module, and an unused import would trip `noUnusedLocals`.
 */
/// <reference types="@react-three/fiber" />

import { useMemo } from 'react'
import type React from 'react'
import type * as THREE from 'three'

import { COURT } from '../game/constants'
import type { PlayerSide } from '../game/types'
import { VENUE_PALETTE } from '../game/venues'
import type { Venue } from '../game/venues'
import { VENUE_SURFACE } from '../game/rules'
import { grainFor, netTexture, wearTexture } from './textures'
import { Stadium } from './Stadium'
import { Sky, VenueScenery } from './VenueScenery'

/* ------------------------------------------------------------------ *
 * Derived geometry
 * ------------------------------------------------------------------ */

/** Full playfield extent: the lines plus the runoff players may chase into. */
const FIELD_HALF_X = COURT.halfWidth + COURT.runoffX
const FIELD_HALF_Z = COURT.halfLength + COURT.runoffZ

/**
 * Lines are drawn as flat boxes floating just above the surface rather than
 * being part of it. On a plane this large, coplanar geometry z-fights badly at
 * distance because the depth buffer loses precision, so we lift the paint by a
 * visible-to-the-depth-buffer but not-to-the-eye amount and additionally bias
 * it with polygonOffset. Either alone is flaky at grazing camera angles; both
 * together are stable.
 */
const LINE_Y = 0.01
/** Paint is 2mm thick so the box has real volume and no degenerate normals. */
const LINE_THICKNESS = 0.002
const HALF_LINE = COURT.lineWidth / 2

/** Baseline centre marks, as on a real court: short stubs on the centre line. */
const CENTRE_MARK_LENGTH = 0.3

/** Posts stand just outside the sidelines, as on a real court. */
const POST_X = COURT.halfWidth + 0.4
const POST_RADIUS = 0.055
/** Posts rise slightly above the net so the cord reads as hanging from them. */
const POST_HEIGHT = COURT.netHeight + 0.07

/** Width of the white band capping the top of the net. */
const NET_BAND_HEIGHT = 0.06
/** The mesh panel stops where the band begins so the two do not overlap. */
const NET_MESH_HEIGHT = COURT.netHeight - NET_BAND_HEIGHT
/** Net spans post to post, a little wider than the court itself. */
const NET_HALF_WIDTH = POST_X

/**
 * Advertising boards just beyond the runoff. They used to be 2.6m walls, which
 * hid everything behind them; at board height the stands show over the top.
 */
const WALL_HALF_X = FIELD_HALF_X + 1.6
/*
 * The end boards stand well back, as at a real stadium. They have to: the
 * third-person camera trails 6.2m behind a player, and a player can retreat to
 * the very back of the runoff (z = 15.3), which puts the camera at z = 21.5.
 * Boards any closer put the camera behind them, and they then cover the bottom
 * of the screen and hide the player's feet.
 */
const WALL_HALF_Z = FIELD_HALF_Z + 7.0

/**
 * The ground under the stadium: just past the stands and floodlights (which
 * reach x = 20.2, z = 32). Everything beyond is the venue's map, built in
 * Blender, which leaves a hole of |x| < 22, |z| < 36 for this plane to fill
 * (HOLE_X / HOLE_Z in art/venues/build_venues.py). The 2m overlap sits under
 * this plane, so the seam never shows. Keeping the plane this small is what
 * lets a map put its sea or harbour BELOW ground level.
 */
const GROUND_HALF_X = 24
const GROUND_HALF_Z = 38
const WALL_HEIGHT = 1.1
const WALL_THICKNESS = 0.3
/** Coloured stripe along the inner face of the boards. */
const BOARD_STRIPE_HEIGHT = 0.32

/**
 * Directional light shadow bounds. An orthographic shadow camera spreads its
 * fixed-resolution shadow map over whatever area it covers, so we size it to
 * just contain the playfield (plus a small margin for players and the ball
 * arcing overhead). Making it larger would blur every shadow for no gain; the
 * ball's shadow is the main depth cue for judging where a lob will land, so it
 * needs the texels.
 */
const SHADOW_EXTENT = Math.max(FIELD_HALF_X, FIELD_HALF_Z) + 2

/** Light direction. Offset on X and Z so shadows fall diagonally, not flat. */
const SUN_POSITION: readonly [number, number, number] = [14, 22, 10]

/* ------------------------------------------------------------------ *
 * Palette: clean stylized, flat pleasant colours rather than photoreal.
 * ------------------------------------------------------------------ */

/*
 * Fixed colours: the net and the boards look the same at every venue. The
 * surface, lines, ground and light come from the venue's palette
 * (`VENUE_PALETTE` in game/venues.ts).
 *
 * Each palette keeps the in-bounds area a different hue from the runoff, not
 * just a darker shade of it: that contrast is the main thing that makes the
 * playing area legible at a glance.
 */
const COLORS = {
  netMesh: '#1b2733',
  netBand: '#f4f7fa',
  post: '#3e4a56',
  wall: '#1f3446',
  wallCap: '#2c4a63',
} as const

/**
 * Freeze a static object's transform.
 *
 * Nothing in the court ever moves, so recomputing its matrix every frame is
 * waste. But setting `matrixAutoUpdate={false}` as a JSX prop is a trap:
 * three.js then never builds the matrix from `position`/`rotation` AT ALL, so
 * the declared transform is silently discarded and the object renders
 * unrotated at the origin. That is what turned this court into vertical
 * planks floating in the void.
 *
 * Doing it through a ref callback computes the matrix once from the props
 * React has already applied, and only then stops further updates, so the
 * optimisation keeps the transform instead of dropping it.
 */
function freezeTransform(object: THREE.Object3D | null): void {
  if (!object) return
  object.updateMatrix()
  object.matrixAutoUpdate = false
}

/* ------------------------------------------------------------------ *
 * Line helper
 * ------------------------------------------------------------------ */

type LineProps = {
  /** Centre of the stripe, in world XZ. */
  readonly position: readonly [number, number]
  /** Size on X and Z. */
  readonly size: readonly [number, number]
  /** Paint colour; set by the venue. */
  readonly color: string
}

/**
 * One painted stripe. Every stripe shares the same unit box geometry via
 * `scale`, so the whole set of lines costs one geometry upload instead of a
 * dozen; three.js reuses the cached buffer for each mesh.
 */
function Line({ position, size, color }: LineProps) {
  return (
    <mesh
      position={[position[0], LINE_Y, position[1]]}
      scale={[size[0], LINE_THICKNESS, size[1]]}
      ref={freezeTransform}
      receiveShadow
    >
      <boxGeometry args={[1, 1, 1]} />
      {/*
        polygonOffset pushes the rasterised depth of the paint toward the
        camera, which stops the surface below from punching through when the
        camera is nearly edge-on to the court.
      */}
      <meshStandardMaterial
        color={color}
        roughness={0.85}
        metalness={0}
        polygonOffset
        polygonOffsetFactor={-2}
        polygonOffsetUnits={-2}
      />
    </mesh>
  )
}

/* ------------------------------------------------------------------ *
 * Court
 * ------------------------------------------------------------------ */

/**
 * Mowing stripes for a grass court: bands across the court in a second
 * green, lifted between the surface and the paint so neither z-fights.
 */
function GrassStripes({ color, map }: { color: string; map: THREE.Texture }): React.ReactElement {
  const bands = 12
  const length = (FIELD_HALF_Z * 2) / bands
  return (
    <>
      {Array.from({ length: bands / 2 }, (_, i) => (
        <mesh
          key={i}
          rotation={[-Math.PI / 2, 0, 0]}
          position={[0, 0.006, -FIELD_HALF_Z + length * (i * 2 + 0.5)]}
          receiveShadow
          ref={freezeTransform}
        >
          <planeGeometry args={[FIELD_HALF_X * 2, length]} />
          <meshStandardMaterial color={color} map={map} roughness={0.95} metalness={0} />
        </mesh>
      ))}
    </>
  )
}

export function Court({
  venue,
  side,
}: {
  venue: Venue
  /** The local player's side: the venue's landmark goes beyond the far end. */
  side: PlayerSide
}): React.ReactElement {
  const pal = VENUE_PALETTE[venue]
  // Side 0 defends -Z and looks toward +Z, so its far end is +Z.
  const farSign = side === 0 ? 1 : -1
  const surface = VENUE_SURFACE[venue]
  const maps = useMemo(
    () => ({
      field: grainFor(surface, FIELD_HALF_X * 2, FIELD_HALF_Z * 2),
      court: grainFor(surface, COURT.halfWidth * 2, COURT.halfLength * 2),
      stripe: grainFor(surface, FIELD_HALF_X * 2, FIELD_HALF_Z / 6),
      wear: wearTexture(),
      net: netTexture(NET_HALF_WIDTH * 2, NET_MESH_HEIGHT),
    }),
    [surface],
  )
  return (
    <group>
      <Sky palette={pal} />
      {/* ---------- Lighting ---------- */}

      {/*
        Ambient keeps shadowed faces readable; the directional light does the
        actual shaping. Kept fairly high because a fully dark shadow side makes
        the stylized flat colours look muddy.
      */}
      <ambientLight intensity={pal.ambientIntensity} color={pal.ambient} />

      <directionalLight
        position={[...SUN_POSITION]}
        intensity={pal.sunIntensity}
        color={pal.sun}
        castShadow
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-camera-left={-SHADOW_EXTENT}
        shadow-camera-right={SHADOW_EXTENT}
        shadow-camera-top={SHADOW_EXTENT}
        shadow-camera-bottom={-SHADOW_EXTENT}
        shadow-camera-near={1}
        shadow-camera-far={60}
        /*
          Small bias values fight shadow acne on the big flat court without
          detaching the ball's shadow from the ball, which would break the
          depth cue players use to read a bounce. normalBias handles the
          curved player and ball meshes; bias handles the flat surface.
        */
        shadow-bias={-0.0005}
        shadow-normalBias={0.02}
      />

      {/*
        Two low lights from the other sides. The sun alone left every player
        dark from behind, which is how you see your own. They are nearly level
        with the ground, so they lift the people and hardly touch the court.
      */}
      <directionalLight position={[-16, 4, -20]} intensity={pal.sunIntensity * 0.5} color={pal.ambient} />
      <directionalLight position={[10, 3.5, -22]} intensity={pal.sunIntensity * 0.28} color={pal.sun} />

      {/* ---------- Court surface ---------- */}

      {/*
        planeGeometry is authored in XY, so it needs rotating onto the XZ
        ground plane. It covers the full playfield including the runoff.
      */}
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, 0, 0]}
        receiveShadow
        ref={freezeTransform}
      >
        <planeGeometry args={[FIELD_HALF_X * 2, FIELD_HALF_Z * 2]} />
        <meshStandardMaterial
          color={pal.runoff}
          map={maps.field}
          roughness={0.95}
          metalness={0}
        />
      </mesh>

      {/*
        The in-bounds area in a lighter blue, lifted a hair above the runoff so
        the two coplanar planes cannot z-fight with each other.
      */}
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, 0.004, 0]}
        receiveShadow
        ref={freezeTransform}
      >
        <planeGeometry args={[COURT.halfWidth * 2, COURT.halfLength * 2]} />
        <meshStandardMaterial
          color={pal.court}
          map={maps.court}
          roughness={0.95}
          metalness={0}
        />
      </mesh>

      {pal.stripes ? <GrassStripes color={pal.stripes} map={maps.stripe} /> : null}

      {/* Worn patches along the baselines. A hard court does not wear like that. */}
      {surface !== 'hard' && <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.0075, 0]} ref={freezeTransform}>
        <planeGeometry args={[COURT.halfWidth * 2.3, COURT.halfLength * 2.4]} />
        <meshLambertMaterial map={maps.wear} color="#f3e3c3" transparent depthWrite={false} />
      </mesh>}

      {/* ---------- Painted lines ---------- */}

      {/* Sidelines: full length of the court, one per side. */}
      <Line
        color={pal.line}
        position={[-COURT.halfWidth + HALF_LINE, 0]}
        size={[COURT.lineWidth, COURT.halfLength * 2]}
      />
      <Line
        color={pal.line}
        position={[COURT.halfWidth - HALF_LINE, 0]}
        size={[COURT.lineWidth, COURT.halfLength * 2]}
      />

      {/* Baselines: across the full width at each end. */}
      <Line
        color={pal.line}
        position={[0, -COURT.halfLength + HALF_LINE]}
        size={[COURT.halfWidth * 2, COURT.lineWidth]}
      />
      <Line
        color={pal.line}
        position={[0, COURT.halfLength - HALF_LINE]}
        size={[COURT.halfWidth * 2, COURT.lineWidth]}
      />

      {/* Service lines, one either side of the net. */}
      <Line
        color={pal.line}
        position={[0, -COURT.serviceLine]}
        size={[COURT.halfWidth * 2, COURT.lineWidth]}
      />
      <Line
        color={pal.line}
        position={[0, COURT.serviceLine]}
        size={[COURT.halfWidth * 2, COURT.lineWidth]}
      />

      {/* Centre service line: runs service line to service line through Z = 0. */}
      <Line
        color={pal.line}
        position={[0, 0]}
        size={[COURT.lineWidth, COURT.serviceLine * 2]}
      />

      {/* Centre marks: short stubs on each baseline, pointing into the court. */}
      <Line
        color={pal.line}
        position={[0, -COURT.halfLength + CENTRE_MARK_LENGTH / 2]}
        size={[COURT.lineWidth, CENTRE_MARK_LENGTH]}
      />
      <Line
        color={pal.line}
        position={[0, COURT.halfLength - CENTRE_MARK_LENGTH / 2]}
        size={[COURT.lineWidth, CENTRE_MARK_LENGTH]}
      />

      {/* ---------- Net ---------- */}

      <group position={[0, 0, 0]}>
        {/*
          The mesh panel. A real net is see-through, and an opaque wall at the
          centre of the court would hide the far player's feet, so this is a
          semi-transparent dark panel. depthWrite is off so transparent pixels
          do not occlude whatever is drawn behind them in an arbitrary order.
        */}
        <mesh
          position={[0, NET_MESH_HEIGHT / 2, 0]}
          ref={freezeTransform}
        >
          <boxGeometry args={[NET_HALF_WIDTH * 2, NET_MESH_HEIGHT, 0.02]} />
          <meshStandardMaterial
            color={COLORS.netMesh}
            map={maps.net}
            roughness={0.9}
            metalness={0}
            transparent
            opacity={0.9}
            depthWrite={false}
          />
        </mesh>

        {/* White band capping the top edge, the thing that reads as "net". */}
        <mesh
          position={[0, NET_MESH_HEIGHT + NET_BAND_HEIGHT / 2, 0]}
          castShadow
          ref={freezeTransform}
        >
          <boxGeometry args={[NET_HALF_WIDTH * 2, NET_BAND_HEIGHT, 0.035]} />
          <meshStandardMaterial
            color={COLORS.netBand}
            roughness={0.7}
            metalness={0}
          />
        </mesh>

        {/* The strap that holds the middle of the net down. */}
        <mesh position={[0, NET_MESH_HEIGHT / 2, 0]} ref={freezeTransform}>
          <boxGeometry args={[0.06, NET_MESH_HEIGHT, 0.03]} />
          <meshStandardMaterial color={COLORS.netBand} roughness={0.7} metalness={0} />
        </mesh>

        {/* Posts, just outside each sideline. */}
        <mesh
          position={[-POST_X, POST_HEIGHT / 2, 0]}
          castShadow
          receiveShadow
          ref={freezeTransform}
        >
          <cylinderGeometry args={[POST_RADIUS, POST_RADIUS, POST_HEIGHT, 10]} />
          <meshStandardMaterial
            color={COLORS.post}
            roughness={0.5}
            metalness={0.3}
          />
        </mesh>
        <mesh
          position={[POST_X, POST_HEIGHT / 2, 0]}
          castShadow
          receiveShadow
          ref={freezeTransform}
        >
          <cylinderGeometry args={[POST_RADIUS, POST_RADIUS, POST_HEIGHT, 10]} />
          <meshStandardMaterial
            color={COLORS.post}
            roughness={0.5}
            metalness={0.3}
          />
        </mesh>
      </group>

      {/* ---------- Surroundings ---------- */}

      {/*
        The ground under the stadium, in the venue's ground colour; the map
        carries it on from the edge. Dropped below the court surface to keep
        the two from z-fighting.
      */}
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, -0.05, 0]}
        receiveShadow
        ref={freezeTransform}
      >
        <planeGeometry args={[GROUND_HALF_X * 2, GROUND_HALF_Z * 2]} />
        <meshStandardMaterial
          color={pal.ground}
          roughness={1}
          metalness={0}
        />
      </mesh>

      {/*
        Four advertising boards around the runoff. Boxes rather than a hollow
        extrusion: the inner faces are all the camera ever sees, and four boxes
        are cheaper than any lathe or shape geometry would be. Each carries a
        bright stripe on its inner face, the way courtside boards do.
      */}
      {[
        // [x, z, sizeX, sizeZ, inward normal X, inward normal Z]
        [0, -WALL_HALF_Z, WALL_HALF_X * 2, WALL_THICKNESS, 0, 1],
        [0, WALL_HALF_Z, WALL_HALF_X * 2, WALL_THICKNESS, 0, -1],
        [-WALL_HALF_X, 0, WALL_THICKNESS, WALL_HALF_Z * 2, 1, 0],
        [WALL_HALF_X, 0, WALL_THICKNESS, WALL_HALF_Z * 2, -1, 0],
      ].map(([x, z, sx, sz, nx, nz], index) => (
        <group key={index}>
          <mesh
            position={[x, WALL_HEIGHT / 2, z]}
            castShadow
            receiveShadow
            ref={freezeTransform}
          >
            <boxGeometry args={[sx, WALL_HEIGHT, sz]} />
            <meshStandardMaterial
              color={index < 2 ? COLORS.wall : COLORS.wallCap}
              roughness={0.9}
              metalness={0}
            />
          </mesh>
          <mesh
            position={[
              x + nx * (WALL_THICKNESS / 2 + 0.01),
              WALL_HEIGHT * 0.55,
              z + nz * (WALL_THICKNESS / 2 + 0.01),
            ]}
            ref={freezeTransform}
          >
            <boxGeometry
              args={[
                nx === 0 ? sx - 0.4 : 0.02,
                BOARD_STRIPE_HEIGHT,
                nz === 0 ? sz - 0.4 : 0.02,
              ]}
            />
            <meshStandardMaterial color={pal.boardStripe} roughness={0.6} metalness={0} />
          </mesh>
        </group>
      ))}

      <Stadium wallHalfX={WALL_HALF_X} wallHalfZ={WALL_HALF_Z} standColors={pal.stands} />
      <VenueScenery venue={venue} farSign={farSign} />
    </group>
  )
}
