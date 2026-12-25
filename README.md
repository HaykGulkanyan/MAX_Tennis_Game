# MAX Tennis Game

A 3D tennis game you play in the browser. Build your own player and take them
from the amateur circuit up the tour in **career mode**, unlock 24 original
players for your collection, play a quick match against the computer, or send a
friend a link and play them directly: the two browsers talk to each other
peer-to-peer over WebRTC, so there is no game server in between. Built with
React, Vite and TypeScript.

## How to play

| Control | Action |
| --- | --- |
| `W` `A` `S` `D` | Move your player |
| Mouse | Aims the target marker on the court |
| Left click | Hit the ball, or serve |
| Hold right click | Charge power |
| Hold `Shift` | Slice (on a serve: slice serve) |
| Hold `Space` | Lob |
| Hold `Q` | Drop shot |
| Hold `E` | Flat drive (on a serve: big flat serve) |
| `C` | Switch camera view |
| `V` | Turn the umpire's score calls on or off |

Where you point the marker is where the ball is headed, so aiming matters as much
as timing. Click when the ball is about a racket's length away: a perfectly timed
shot hits harder and lands closer to the marker (you will see **PERFECT!**), while
a late, stretched or on-the-run shot wanders and can go out. If you do not click,
an auto-swing still returns the ball, but softly and safely.

With nothing held, a shot is a topspin drive and a serve is a safe kick serve.
Running drains your **stamina** during a rally; a tired player is slower and less
accurate, and recovers between points.

### Scoring

Real tennis rules. Serve from behind the baseline into the service box
diagonally opposite, from the right-hand side on the first point and switching
sides every point. A serve that misses the box (or hits the net) is a **fault**
and you get a second serve; miss that too and it is a **double fault**. A serve
that clips the net and lands in is a **let** and is replayed.

Within a game, points go love, 15, 30, 40, then game. At 40-40 it is **deuce**;
the next point gives that player the **advantage**, and winning the point after
that wins the game, while losing it goes back to deuce, as many times as it
takes. One player serves a whole game and the serve alternates each game.

Choose the match length on the Play page (it also applies to rooms you host):

| Format | Sets |
| --- | --- |
| Classic | First to 3 games |
| Short set (default) | One set to 4 games, tie-break at 4-all |
| Best of 3 short sets | Sets to 4 games |
| Full set | One set to 6 games, tie-break at 6-all |
| Best of 3 sets | Real tennis |
| Best of 5 sets | Grand final length |

A tie-break is first to 7 points with a two-point lead; the serve changes after
the first point and then every two points. The end screen shows the match stats:
aces, double faults, first serves in, winners, errors and perfect shots.

The chair umpire calls every point the way it is called at a Grand Slam,
server's score first: "Fifteen, love.", "Thirty all.", "Deuce!",
"Advantage, Max!", "Game, Max. Max leads. Two games to one.",
"Game, set and match, Max!". The voice is recorded, so it sounds the same on
every device. It knows the names of all the collection players, Max and the
computer; for any other name it makes the call without it ("Advantage,
server.").

## Venues

Before every match, rematches included, you vote on where to play:

| Venue | Court |
| --- | --- |
| Sunset Beach: sand, sea and palm trees | Clay |
| Paris: the Eiffel Tower | Grass |
| Sydney Harbour: the Opera House and the Harbour Bridge | Hard |

Against the computer or in practice, you just pick one. Online, both players
vote within 15 seconds: if you agree, that venue it is; if not, a coin flip
picks one of the two votes. If someone does not vote in time, the votes cast
so far decide.

Each court plays differently. **Clay** sits the ball up and slows it down, and
players slide, so rallies are long. **Grass** keeps the ball low and fast: big
serves and slices win points. **Hard** is in between. Topspin kicks up off the
bounce; slice and drop shots stay low.

## Career mode

**New career** on the main menu opens the character creator, seven steps with
a live 3D preview (Front, Side, Back and Face angles; drag to turn):

1. **Identity:** first and last name, nickname, nationality, age (16-24)
2. **Body:** height, build, upper body and head size, skin tone
3. **Face:** expression, eye colour, hair and hair colour, facial hair
4. **Outfit:** shirt, design, shorts, socks, shoes, warm-up jacket, cap or
   headband, wristbands
5. **Equipment:** racket and grip colour (better rackets come later)
6. **Playstyle:** aggressive baseliner, defensive counterpuncher, all-court
   player or serve-and-volley specialist, each with its own starting attributes
7. **Review**, then **Start career**

The career hub shows your level, XP, record, credits and development points,
the story, and a **city map** with six places to walk into:

- **Home:** sleep until tomorrow, and change your outfit.
- **Academy:** practice matches against three opponents picked for you, one
  easier, one about even and one harder.
- **Training courts:** ten drills, each a short timing game that raises two
  attributes; also where you spend development points.
- **Sports store:** buy rackets (which change your attributes) and outfits.
- **Tennis center:** world rankings, sponsors, your tournament history,
  achievements and player collection.
- **Stadium:** tour tournaments, story tournaments, and the Sunday Showdown:
  one match a week for double prize money.

Story missions show up on the map where they happen. Paris opens in chapter 4
and Sydney in chapter 5; free matches are played in the city you are in.

**The tour** opens after the Summer Cup in the story. Every week has a
Challenger anyone can enter and one bigger event (Tour, Masters or Major) that
needs a ranking. Enter from Wednesday to Saturday; your rounds then wait for
you. Finals are best of three. Results earn ranking points, which fade a little
each week, while the other players compete for the same places.

**Sponsors** (from chapter 2) offer contracts: a signing fee, weekly pay, and a
bonus or exclusive gear for reaching a goal. Missing the goal costs nothing.

**Days and energy.** Matches and drills use energy; sleeping gives it back.
Being tired only makes drills less effective. It never stops you playing, and
the story always waits.

**The phone** has messages from the people you meet (your replies change how
close you are), the Rally news feed, a calendar, and your stats and ranking.

You earn 3 development points per level, for ten attributes: forehand,
backhand, serve, volley, speed, stamina, accuracy, power, reflexes and
consistency. Higher values cost more, up to 99. Attributes really change the
tennis: shot speed, error, reach and stamina all come from them. Stronger
opponents pay more XP and prize money, and a loss still pays something.

Career matches are one short set (first to 4 games) by default; **Settings**
switches them to full six-game sets.

The career saves itself after every change, with a backup of the save before
it. If a save cannot be read, the backup is loaded and the hub says so.

## Story mode

**The Road to Legend** runs through six chapters, from an unknown in Port
Solano to the Crown Championship: 30+ main missions, 16 side stories and 11
characters. A new career opens straight into it, and **Continue story** on the
career hub picks it up again.

- **Scenes** play in 3D with subtitles and recorded voices, one for each
  character. Your own name is only shown, never spoken.
  Click, Space or Enter continues, 1-4 picks an answer, Esc skips to the next
  choice. Voices, subtitle speed and auto-advance are in Settings.
- **Choices** change how close you are to people (or how much a rival respects
  you). That opens side stories and changes later scenes and the ending.
- **Missions** are scenes, matches with an objective (win, hit perfect shots,
  serve aces...) or small tournaments whose final is best of three sets.
- **Losing never blocks the story.** People react, the story moves on, and you
  can retry the mission later for its full reward.
- **People** shows every bond; **Scenes** replays anything you have watched.

## Player collection

The **Players** page holds Max and 24 original players in six tiers (Rookie,
Amateur, Rising Star, Professional, Elite, Legendary). Each has their own look,
attributes, playing style, story and a challenge that unlocks them: win
matches, reach a level, serve aces, beat a rival. Locked players show as a
silhouette with how far along you are. Three are open from the start.

Pick an unlocked player to see them in 3D, then **Play as** them or **Play
against** them in a quick match: they bring their attributes and style with
them. Every picture of a player in the menus is drawn from the real game model.

## Customize your player

Your Quick Match and online player is separate from your career player. Press
**Customize** on the Players page (or on the name screen when joining a
friend) to change their look, with a 3D preview you can drag to turn:

- **Hair:** style and colour
- **Skin:** tone
- **Shirt:** colour, design (stripes, hoops, sash, star or your own number),
  design colour, and shorts colour
- **Shoes:** colour
- **Face:** happy, focused, angry, surprised or cool
- **Extras:** a cap, headband or wristbands, and your racket colour

**Randomize** rolls a whole new look. Your look is saved in your browser, and
in an online match your opponent sees it too.

## Playing online

Press **Play with a Friend** to open a room. Then either:

- **Wait for someone online.** Your room appears in the **Online rooms** list
  on everyone's main menu, and anyone can press **Join**.
- **Invite a friend.** Send them the room link; they open it and join.

A room only stays in the list while it can be joined. It disappears as soon as
someone joins, the match starts, or the host cancels or closes the page. Turn
off **Show in online rooms** in your room to keep it private, so that only
people with the link can join. If someone tries to join a room that just
filled, they are told it is full.

There is no game server. The two players' browsers exchange game state
directly over WebRTC, and the room list is kept by one of the online players'
browsers: if that player leaves, another browser takes the list over within a
few seconds.

## Local development

```bash
npm install
npm run dev
```

## Simulation checks

The rules engine has a headless check suite. Run it with:

```bash
npm run check        # everything: rules, network guest, career, full AI matches
npm run check:sim    # the rules engine
npm run check:story  # story script and rules: plays the whole story many ways
npm run check:world  # days, energy, training, travel, phone and rankings
npm run check:tour   # tournaments, rankings and sponsors, with two-year careers
npm run check:polish # pressure points, cinematic cameras, the soundtrack's score
npm run check:career # career rules: XP, levels, unlocks, shop, save and recovery
npm run check:match  # whole AI-vs-AI matches on every surface and format
```

## Deployment

Pushes to `main` build and deploy to GitHub Pages automatically through the
workflow in `.github/workflows/deploy.yml`.

For this to work, GitHub Pages has to be enabled on the repository: go to
**Settings > Pages** and set the source to **GitHub Actions**.

## A note on devices

This is desktop-first. It needs a keyboard and a mouse, since movement is on WASD
and both aiming and hitting are on the mouse. Phones and tablets are not supported
for play.
