# MAX Tennis Game — build notes

3D two-player tennis, React + Vite, deployed to GitHub Pages, friends join by link.

## Agreed spec

| Decision | Choice |
| --- | --- |
| Networking | PeerJS (P2P over WebRTC), no backend. Host is authoritative. |
| Gameplay | Arcade tennis |
| Camera | Behind-player 3rd person (each player sees their own side) |
| Visuals | Clean stylized — geometric primitives for the scene; the players are one rigged, animated model built in Blender (see below) |
| Scoring | First to 11, win by 2 |
| Controls | WASD move, mouse aims a court marker, **LMB** = shot, **hold RMB** = charge power. Auto-swing covers you if you do not click. |
| Extras | AI opponent, sound effects, player name + shirt colour |
| Join flow | Invite link auto-joins after a name/colour prompt |
| Netcode | Client-side prediction + reconciliation, ball interpolated |
| Fairness | Host delays its own input by ~RTT so both sides feel the same |
| Disconnects | Pause and wait; same link rejoins and resumes at the score |
| AI | Selectable Easy / Medium / Hard |
| Serving | Simple: aim, click, hold RMB for power. No faults, no service boxes |
| Rally depth | **Lean on purpose** — no sprint, stamina or shot types |
| Also building | Rematch without re-inviting, practice mode vs a wall, spectators |
| Priority | Feel over looks |
| Audience | Friends, link shared around. Desktop-first; must not break on mobile |
| Repo | Public, GitHub Pages |

## Status

**Done — the rules engine, and it is verified.**

- `src/game/constants.ts` — court geometry and all tuning values
- `src/game/types.ts` — shared types; the host/guest network contract
- `src/game/simulation.ts` — the authoritative simulation (no React, no THREE)
- `test/simulation.check.ts` — 56 headless checks, all passing

The types already carry what the later decisions need, so the network layer can
be built without reopening the simulation:

- `PlayerInput.seq` + `GameSnapshot.ackedSeq` — client-side prediction. The
  guest keeps unacknowledged inputs and replays them over each snapshot.
- `GameSnapshot.paused` — disconnect/rejoin. A paused step is a complete no-op,
  so the match resumes mid-point at the same score.
- `PeerRole`, `HostMessage.welcome` — spectators (snapshots out, inputs ignored).
- `ping`/`pong` — the latency estimate that drives the host's input delay.

**Stepping is verified deterministic** (check 24), which is the property
prediction rests on: replaying the same inputs, including from a serialised
snapshot, lands on exactly the same state. Anything non-deterministic added to
`step` (`Math.random`, `Date.now`, iteration over a `Set`) would break the
guest's view in ways that look like network jitter.

Run the checks with:

```
npm run check:sim
```

### Built in the parallel pass

All compile clean under `strict`, and the production build succeeds.

- `src/audio/sfx.ts` — synthesized WebAudio SFX, no asset files
- `src/game/ai.ts` — Easy/Medium/Hard opponent
- `src/game/input.ts` — keyboard + mouse, per-side mirroring, charge latch
- `src/net/peer.ts` — PeerJS host/guest, room codes, spectators, rejoin
- `src/scene/Court.tsx` — court, net, stadium, lighting
- `src/scene/Actors.tsx` — players, ball, aim marker, blob shadow
- `src/scene/GameScene.tsx` — the frame loop (mutation, never re-render)
- `src/ui/Screens.tsx` + `ui.css` — menu, profile, lobby, HUD, match over
- `src/state/store.ts`, `src/game/engine.ts`, `src/App.tsx` — the wiring
- `.github/workflows/deploy.yml`, `vite.config.ts` — Pages deploy

**`strict` was off in `tsconfig.app.json` and is now on.** Turning it on
immediately surfaced a real type error in the AI. Leave it on.

Two contract mismatches were caught and fixed at integration, both of the kind
that compile fine and fail silently at runtime:

1. The lobby built invite links as `?room=CODE` while the join path parsed
   `?r=CODE`, so **every invite link would have failed to join**. The UI now
   calls `inviteUrlFor` from `net/peer.ts` instead of formatting its own URL.
   Keep that single source of truth.
2. The HUD could not say whose serve it was, because the store did not mirror
   `match.server`. Added to `syncMatch`.

### Bugs found by audit and fixed

Two review passes over the parallel-written code found problems that types and
headless tests could not, because they live in seams no single module owns.

Showstoppers:

- **A/D was inverted for both players.** The camera looking down +Z mirrors X on
  screen, so world +X renders screen-LEFT for side 0 and screen-RIGHT for side 1.
  The code assumed the opposite and flipped both axes together. Verified by
  building the real camera and projecting a point, not by reasoning.
- **Aim drifted with movement.** The camera tracked the player's depth 1:1, and
  since aiming raycasts the cursor onto the court, running forward dragged the
  aim downcourt at running speed. The camera no longer follows Z.
- **A 0.4m band of unreturnable drop shots.** `clampAim` allowed targeting
  z=1.2 while the closest playable ball is `netKeepout - netReach` = 1.6. The
  aim limit is now derived from those constants instead of hardcoded.
- **Guest clicks were eaten.** `sample()` consumes the click latch, and it was
  called both by the engine and by the network send loop, so roughly half of a
  guest's clicks never reached the simulation. The engine now hands the network
  layer the exact input it predicted with (`onLocalInput`).
- **Practice mode deadlocked.** The serve rotates to whoever lost the point, and
  the wall never clicked, so the match froze in `serving` forever.
- **The guest's match was silent and nameless** — the host never broadcast
  `events` or `profiles`.

Also fixed: rematch bouncing straight back to the end screen, leaked ping and
send intervals, double-connect seating you as a frozen spectator, the fairness
delay being dead code (and the ping/pong direction being backwards), a stale
`side` swapping the win and lose sounds, the swing animation playing backwards,
the blob shadow being nearly constant, and the camera lurching on load.

**`PLAYER.moveSpeed` dropped 9.4 -> 7.0.** At 9.4 a defender covered the widest
possible shot in 0.65s while the fastest shot took 1.16s, so placement could
never win a point and rallies only ended on unforced errors. This is the number
most likely to need another pass after playing.

### Still to build

Everything above compiles and the app builds, but **none of it has been played
yet**. That is the honest state: verified by types and by the headless
simulation checks, not by a human hitting a ball. What remains:

1. **Play it.** `npm run dev`. Expect to find real problems here: camera feel,
   whether the aim marker reads clearly, whether auto-swing fires when you
   expect, whether the AI is beatable. This is the step that matters.
2. **Test two browsers locally** (host in one window, open the invite link in
   another) to exercise the P2P path, prediction and the rejoin flow.
3. Practice mode is currently "opponent never moves", which lets you rally
   against your own returns. If that feels pointless, give it a real wall.
4. The JS bundle is ~1.2MB (324KB gzipped), mostly three.js. Fine for a game,
   but code-splitting the menu from the scene would speed first load.
5. Push to GitHub and enable Pages (Settings > Pages > source "GitHub Actions").

## Phase 1 of the career transformation: real tennis rules

The game is being turned into a story/career game in phases (see the project
brief). Phase 1 made the tennis itself deep enough to carry that. The old
"lean on purpose" spec (no faults, no shot types, no stamina) is superseded.

New and changed modules:

- `src/game/rules.ts` — surfaces, match formats, attributes, shot types, and
  `MatchConfig`, which travels in `GameSnapshot.config` so a guest plays by the
  host's rules. Everything from the network goes through `sanitize*`.
- `src/game/ballPhysics.ts` — spin and surface effects on flight and bounce,
  shared by the simulation and the AI so their models cannot drift apart.
- `src/game/simulation.ts` — service boxes, faults, double faults, lets (net
  cord), sets and tie-breaks, shot types, timing quality, shot error, stamina,
  attributes and match stats.
- `src/game/ai.ts` — serves into the correct box (safe second serves), picks
  shot types, times deliberate clicks, and has play styles (`AiStyle`) on top
  of difficulty. Its intercept now searches the post-bounce arc.
- `test/match.check.ts` — whole AI-vs-AI matches on every surface and format.
  The brief's "the scoring can never get stuck" lives here.

Lessons worth keeping (each one cost a debugging round):

- **Shot error is what ends rallies.** Points here end only when someone misses
  or cannot reach the ball. With the AI's new intercept search it reaches
  everything, so without enough error two AIs rallied for 30+ shots. Error
  (`SHOT_ERROR` in simulation.ts) scales with timing quality, pace of the
  incoming ball, hitting on the run, stamina and attributes. Tune it with
  `npm run check:match`, which prints shots per point per surface.
- **The auto-swing must not fire at the edge of reach.** It used to fire on
  the first tick the ball was reachable, which is full stretch: a poor contact,
  and it left no window for a better-timed click. It now waits for the ball's
  closest approach (or `IDEAL_CONTACT`), so a click before that always wins.
- **A ball that bounces in and leaves the playfield is a winner.** It used to be
  scored against the striker, however good the shot.
- **Randomness lives in `snapshot.rng`**, never `Math.random`, or check 24
  (determinism, which guest prediction depends on) breaks.
- **Which side is "right".** Side 0 faces +Z and its right hand is world -X;
  side 1's is +X (`rightDir`). The broadcast camera sits off to +X for both
  sides, so a screenshot can look mirrored when it is not; project points
  through the real camera before deciding something is backwards.

Online matches always use equal attributes. Quick matches use the format picked
on the Play page and the venue's surface.

## Phase 2: character creation, attributes, XP, saves, collection

New modules (all of `src/career/` is pure data and functions, tested headless
by `test/career.check.ts`):

- `career/career.ts` — the `Career` object and every rule that changes it:
  `newCareer`, `sanitizeCareer` (repairs anything loaded, never throws),
  `xpToNext`, `upgradeAttribute`, `applyMatchResult`, `applyUnlocks`, the shop
  (`buyItem`, `equipRacket`, `wearOutfit`), achievements, `suggestOpponents`.
- `career/roster.ts` — the 24 original players. `career/catalog.ts` —
  nationalities, playstyles, rackets and outfits. `career/requirements.ts` —
  one `Requirement` type for players, items and achievements, with `isMet`,
  `progressToward` and `describe`.
- `career/save.ts` — `SaveManager`: main key plus a backup of the previous
  good save; load falls back to the backup and heals the main copy. Storage is
  injected, so node checks use an in-memory map.
- `career/useCareer.ts` — the zustand store. Every change goes through
  `commit`, which saves, so nothing can change the career and forget to save.
- `ui/career/` — creator, hub, rewards, the shared 3D `AvatarPreview` and
  controls. `ui/site/PlayersPage.tsx` is now the collection,
  `ui/site/SettingsPage.tsx` is new.
- `ui/portraits.tsx` + `ui/portraitStore.ts` — one hidden canvas draws every
  player picture the menus show, newest request first, cached per look. This
  replaced the old webp player pictures, several of which were real-player
  likenesses.

A career match records itself in App.tsx's match-over effect, once
(`careerRecorded`), so closing the page on the end screen still keeps the
result. Quitting halfway records nothing. In development builds the two stores
are on `window.__maxtennis` for browser tests.

Lessons worth keeping:

- **Scaling bones on top of an animation must not compound.** Torso and head
  size multiply the chest and head bone scales after `mixer.update`. When no
  clip writes those scales (a still preview), multiplying again every frame
  grew the torso without limit. `PlayerModel` now divides last frame's factor
  out before the update.
- **The model streams in behind `Player`'s own Suspense.** A capture counted
  from mount can fire before the first animation update and catch the bind
  pose (a T-pose). The portrait studio counts frames only once the `head`
  bone exists.
- **Software rendering is slow.** In headless Chrome with SwiftShader a short
  set takes over ten minutes and timers lag by seconds. Use a small window for
  real matches, and the dev hook for screens that only need a state.

## Phase 3: the story

All story rules are pure functions, tested headless by `test/story.check.ts`,
which validates the script and plays the whole story through many times.

- `story/characters.ts` — the cast and their starting bonds. Rivals
  take their look from the collection roster.
- `story/scenes.ts` — the script. Lines can carry conditions (`if`) on flags,
  bonds and earlier results; choices carry effects.
- `story/missions.ts` — chapters and missions. The last main mission of a
  chapter closes it, won or lost.
- `story/story.ts` — conditions, mission state, `recordStoryMatch`,
  `completeMission`. Save shape is `StoryState` in `career/career.ts`.
- `ui/story/Cutscene.tsx` — the scene player; `ui/story/sets.tsx` — the rooms.
  Court scenes reuse the match `Court`.
- `ui/story/StoryScreen.tsx` — road, people, scene gallery, chapter cards.

App.tsx drives the flow: `playMission` → scene → match → rewards →
`continueFromRewards` → next round or closing scene. Scene choices are saved
when the scene ends, not as they are made.

- **Match the script to the venue's surface.** Beach is clay, Paris is grass,
  Sydney is hard (`game/venues.ts`).
- **CSS prefixes:** the menu site owns `st-`; story screens use `sy-` and `cs-`.

### Voices

Every spoken line, story and umpire, is a recording in `public/voices`, made
ahead of time with the Kokoro neural voice model (Apache-2.0). Browser speech
is not used.

- `audio/voiceLines.ts` — casting, and the list of everything that is said. A
  recording's file name comes from its voice and words.
- `audio/voices.ts` — playback. A missing recording is skipped, never waited for.
- After changing a line or a voice: `npm install --no-save kokoro-js`, then
  `npm run voices` (Mac only; it records just what is missing). `npm run
  check:voices` fails until that is done.
- Lines that need the player's name carry a `spoken` wording without it.
- The umpire's calls are joined from short clips, with names only for players
  we have recorded.

## Player model

The players are a rigged, animated glTF model, `public/models/player.glb`,
built **entirely by a script**: `art/player/build_player.py`. Nothing is
modelled by hand, so to change the model you edit the script and rebuild:

```
blender -b --factory-startup --python art/player/build_player.py --     --glb public/models/player.glb --renders art/player/renders
```

(`--renders` is optional; it writes preview images and a contact sheet. It
takes about 40 seconds on Blender 5.3.)

How it is made, briefly: the body is a union of ellipsoids and tapered
capsules fused with a voxel remesh; the shirt and shorts are shells lifted off
the body with hems cut by planes; face parts are decals projected onto the
head; the animations are key poses sampled per frame with IK on the feet and
hands, so feet stay planted and both hands stay on the racket.

**One file carries every look.** All hair styles, faces (brows + mouth),
cap, headband, wristbands and sunglasses are separate parts; the game shows
the ones a profile picked and recolours materials by name. The names are the
contract between the script and `src/scene/PlayerModel.tsx`: rename a part or
material in one and you must rename it in the other.

The shirt print (stripes, number...) is still painted on a canvas in the game.
The shirt's UVs are laid out for it: torso wrapped around with the front at
u=0.5, sleeves in the top 10% of the image.

Animation is driven from the simulation without React: `GameScene` writes a
small `PlayerDrive` onto each player's root every frame (velocity, swing timer,
which side the ball is on, whether it is incoming) and the model picks idle,
run, forehand, backhand, serve/overhead and celebration from that. The ball is
struck on the same tick the swing starts, so swing clips start just before
their contact frame, and the player winds up beforehand while the ball comes.

## Phase 4: the city

Rules are pure functions in `world/world.ts`, tested by `test/world.check.ts`;
the save shape is `WorldState` in `career/career.ts`.

- `world/phone.ts` — every message and post, each with the conditions that
  deliver it. `useCareer`'s `commit` runs `deliver` after every change, so
  nothing else has to remember to send anything.
- Energy is gentle by design: nothing may be locked behind it.
- `ui/world/places.ts` — names, map positions, and who you meet where.
- `ui/world/CityMap.tsx` — the map is drawn in code; the town is seeded, so it
  is the same every time.
- `ui/story/StageActor.tsx` is shared by cutscenes and places.
- React effects that call `scrollIntoView` need braces: newer browsers return a
  promise from it, which React would take for a clean-up function and crash.

## Phase 5: the tour

Rules in `tour/tour.ts`, tested by `test/tour.check.ts`; the save shape is
`TourState` in `career/career.ts`. Draws and other players' results are seeded
by the week, so reloading changes nothing.

- `tour/events.ts` — the eight-week season, and what each level is worth.
- `tour/sponsors.ts` — brands and contracts. A finished contract sets the flag
  `deal-<id>`, which also triggers the brand's message on the phone.
- Rankings are points on a curve (`pointsFor`), with unseen players filling the
  gaps between the ones we know. Points fade 4% a week. If you change the fade
  or an event's points, change both, and read the simulated careers that
  `check:tour` prints: always losing must not keep you near the top.
- Story results are credited once each (`MILESTONES`), so the ranking agrees
  with the script. Number one can only be won in the story's match with Zara,
  and is kept until the story ends; after that it is open to anyone.
- `useCareer`'s `settle` runs after every change: ranking credits, sponsor
  bonuses, then messages.

## Phase 6: polish

- `audio/music.ts` is the whole soundtrack, composed in code. `compose(mood,
  bar)` is the score (pure, tested); `playBar` plays it on any audio context,
  so levels can be measured with an `OfflineAudioContext` instead of listening.
  Points are played without music on purpose.
- Three volumes (`store.sound`): music and game sounds are gain nodes in
  `sfx.ts`; voices are set per recording in `voices.ts`.
- `scene/director.ts` has the camera paths for the walk-on and the winner's
  shot, as functions of time. `GameScene` copies them into the camera.
- The walk-on (`ui/cinema/Entrance.tsx`) pauses the engine, so it is only used
  against the computer. Online matches start at once.
- The camera moves in for match point only between points: aiming casts the
  cursor through the camera, so moving it during a point would move the aim.
- `scene/MatchEffects.tsx` draws from fixed pools; events arrive through the
  queue in `scene/fx.ts`, never through React state.
- The opening waits for a key because browsers block sound before one. It shows
  once per visit, and never on invite links, touch screens or with reduced
  motion. Browser tests turn it off with `maxtennis.cinematics` = `off` in
  localStorage.

## Phase 7: final QA

- A match on a Retina screen ran at 30 frames a second on a Radeon Pro 555X.
  The crowd was most of the triangles, so it now uses simpler shapes and
  Lambert materials, and lowered arms are not drawn at all.
- Matches render at up to 1.5 pixels per point (`sharpness` in `App.tsx`), and
  `PerformanceMonitor` lowers that when frames run late.
- In development, `window.__maxtennis` holds the store, the career and the
  current match's engine. Swapping `engine.options.localInput` for a
  `createAi(...)` lets the computer play a real match to its end in a test.
- Measure speed only on a quiet machine: another game running, or the Mac
  sleeping, gives false numbers.

## Venue maps

The three venues are maps built **entirely by a script** in Blender, like the
player: `art/venues/build_venues.py` writes `public/models/venue_beach.glb`,
`venue_paris.glb` and `venue_sydney.glb`. To change a map, edit the script and
rebuild (about 10 seconds for all three):

```
blender -b --factory-startup --python art/venues/build_venues.py --     --out public/models --draco --renders art/venues/renders --blend art/venues
```

`--renders` writes previews from the game's cameras (`art/venues/renders`,
with `sheet.jpg` showing all nine); `--blend` saves `beach.blend` etc. to open
and walk around in Blender (gitignored, like the player's); `--only paris`
rebuilds one map.

- **Beach:** dunes, palms, striped umbrellas and loungers, a lifeguard tower,
  beach huts, a pier, surf, bobbing sailboats, a lighthouse islet, a headland
  and a low sun.
- **Paris:** the Eiffel Tower down the Champ de Mars (lawns, gravel, clipped
  tree rows), avenues of Haussmann buildings, the gold dome of Les Invalides
  over the rooftops, a fountain, a carousel.
- **Sydney:** a harbourside promenade, the Opera House on its point (left), the
  Harbour Bridge (right), ferries, the city with Sydney Tower, the North Shore.

The landmarks are scaled down to fit the camera, but keep real proportions:
the Eiffel Tower's outline is an exponential fitted to its real floors (57m,
115m, 276m of 330m), the bridge is a 503:134 two-hinged arch with its deck at
52m, and the Opera House has the two halls of sails plus the restaurant pair.

Contracts with the game, all of which fail silently if broken:

- **The hole.** A map puts nothing inside |x| < 22, |z| < 36. The court's own
  ground plane covers |x| < 24, |z| < 38 (`GROUND_HALF_*` in `Court.tsx`). That
  plane used to be 900m wide, which hid anything below ground level: it is
  small now so a sea or harbour can sit lower than the court.
- **Orientation.** A map is authored with its landmark beyond +Z; the game
  turns it round for side 1. Sydney is built mirrored (`MIRROR` in the script)
  so the Opera House is on the left of the view, as on the vote card.
- **Material flags** travel as glTF extras: `flat` (faceted shading, restored in
  the shader so the file can share vertices), `unlit`, `nofog`. Nodes named
  `Bob_*` bob on the water and `Cloud_*` drift.
- **Draco.** The maps are Draco-compressed (584KB for all three instead of
  2.5MB) at 20-bit positions: the default 14 bits snaps positions to ~8cm,
  which collapses the few-cm offsets that keep layered ground from flickering.
  The decoder is served from `public/draco` (copied from
  `three/examples/jsm/libs/draco/gltf`), and **every `useGLTF` call must pass
  `DRACO_PATH`**: drei shares one loader and each call resets its path.
- **Distance.** The camera's far plane went 400 -> 700m and each palette now
  has its own fog range, so the 200-300m landmarks are clear and the edge of
  the map (~650m) is always fogged out.

Worth knowing when judging a map: the default broadcast camera looks down
about 26 degrees, so it sees the ground beyond the far stand (beach, lawns,
harbour, boats) but cuts off the tops of tall landmarks. The skyline is what
the third-person camera (C) shows.

### Max, the default character

Max (`public/models/max.glb`) is the character everyone starts as; the
build-your-own player is the other choice on the Customize screen, and the
computer opponent always uses it so the two players never look alike.

He comes from `Max.glb`, a 60MB, 1.9M-triangle AI-generated sculpt with no
skeleton. It is kept out of git (see `.gitignore`); keep a copy to rebuild:

```
blender -b --factory-startup --python art/player/build_max.py --     --src Max.glb --glb public/models/max.glb --renders art/player/renders/max
```

`build_max.py` shrinks the sculpt to 22k triangles, bakes its colour and
surface detail onto the new mesh, gives it the default player's skeleton fitted
to his child proportions, and bakes the SAME animations by running
`build_player.py`'s key poses and IK with every position rescaled to his
shorter limbs (it imports `build_player.py`, whose build only runs as a
script). His joint positions are measured from that particular sculpt, so a
different sculpt needs new landmarks.

His arms rest against his sides, which glues arm and torso together under
automatic weights. `separate_arms` untangles them by surface direction, and
`smooth_weights` keeps the loose sleeves from tearing when an arm goes
overhead. If a new pose shows a torn sleeve or a spike, look there first.

## Physics notes worth keeping

These were all found by the checks, and each one is load-bearing. Changing any
of them will probably break rallies, so re-run `npm run check:sim` after tuning.

- **Shots are solved, not guessed.** `launchBall` computes the arc that lands on
  the aim point, so where you point is where the ball lands (within ~25cm).
  Shot *speed* therefore controls how hard and flat a shot is, not how far it
  travels.
- **Drag is compensated in closed form.** Horizontal speed decays as
  `v0·exp(-k·t)`, so the launch speed is scaled by the inverse of that integral.
  Without this, deep shots land ~2m short.
- **Net clearance is solved iteratively.** Lifting the ball to clear the net
  makes it land later, which moves the net crossing later, which changes the
  height there — the two constraints have to converge together.
- **`PLAYER.netKeepout` (2.6) must stay larger than `PLAYER.reach` (2.1).**
  Otherwise both players can reach over the net, they volley the same ball at
  head height forever, it never lands, and the point can never end. `netReach`
  (1.0) additionally limits how far *forward* a player can reach.
- **Auto-swing only fires after the ball has bounced** and below
  `autoSwingHeight`. Volleying out of the air must be a deliberate click. This
  is what stops two well-positioned players from rallying in mid-air forever.
- **The net is detected by the crossing, not the position**, so a fast ball
  cannot tunnel through it between two ticks.

### A caution about testing this

Handicapping a test opponent by movement *speed* does not work: there is over a
second between shots, so even a slow player always arrives in time. To make a
test player miss, offset the spot they run to (see check 21).

## Line calls, saving and the new look (after Phase 7)

- **Calls** live in `src/game/lineCall.ts`: one rule for serves and rallies, "any part of the ball over any part of the line is in". The simulation judges the exact point of contact, not where the ball is at the end of the tick (that was up to 45 cm further on, and made 27% of "out" calls wrong). `npm run check:calls` compares every landing in whole matches with the true one.
- **Bird's-eye check**: close calls set `snapshot.review`, which also lengthens the pause, so both players online see it. Against the computer, B checks any ball or skips the check. The view is `src/scene/LineCheck.tsx`, the words `src/ui/LineCheckPanel.tsx`. There is no check after the last point of a match.
- **Pause menu**: Esc. Online it does not pause.
- **Saving**: matches against the computer save after every point (`src/state/matchSave.ts`), one quick and one career match. A career match can only be resumed while the career is still at the same moment (`careerKey`). Careers also have three slots (`SaveManager.saveSlot`). `npm run check:saves`.
- **Crowd**: `src/scene/spectator.ts`. Keep it light: over a thousand are drawn, one instanced crowd per stand so hidden stands are skipped.
- **Court grain, wear and the net** are drawn in code in `src/scene/textures.ts`.
- **Bots**: the first read of a shot always counts, however late (`hasRead` in `src/game/ai.ts`); before, easy stood still on about 42% of the balls it had to run for. The match seed is mixed into the bot's randomness so misreads differ from match to match. `npm run check:ai` compares both sides.
- **Running**: in `src/scene/PlayerModel.tsx` the legs keep running while the waist turns the upper body to prepare. Some foot slide remains because there is only one run clip; a side-step clip made in Blender would remove it.
- **Character mesh repairs** (shirt seams, beards, headband) are made once at load in `src/scene/playerMesh.ts`. The heavy eyelids still need Blender.
- **Hair** on the build-your-own model is made in code, lock by lock, in `src/scene/hairMesh.ts`; the hair inside `player.glb` is never shown. Each style has three fits: free, under a headband and under a cap.
- **Hands** are sculpted in code in `src/scene/handMesh.ts`, closed round the grip, and replace the ones in `player.glb`. The positions come from `art/player/build_player.py`: if the arm or grip changes there, change them here too.
