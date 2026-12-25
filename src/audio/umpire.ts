/**
 * The chair umpire's voice: calls the score after every point, in real tennis
 * wording, server's score first: "Fifteen, love.", "Thirty all.", "Deuce!",
 * "Advantage, Nia Okafor!", "Game, Max. Max leads. Two games to one."
 *
 * Calls are put together from recordings (see audio/voiceLines.ts). Names in
 * the collection are recorded; a name you typed yourself is simply left out.
 */

import type { PlayerSide } from '../game/types'
import { FAULT_CALL, gameLines, letCall, matchLines, pointLines, setLines, umpireClip } from './voiceLines'
import type { CallReason } from './voiceLines'
import { VoiceChannel } from './voices'

export type { CallReason }

let enabled = true
const channel = new VoiceChannel()

export function setUmpireVoice(on: boolean): void {
  enabled = on
  if (!on) channel.stop()
}

/** Stop a call mid-sentence, e.g. when leaving a match. */
export function hushUmpire(): void {
  channel.stop()
}

/**
 * A new call replaces one still being spoken: in a fast match, a call that
 * trails into the next point is worse than a call cut short.
 */
function say(lines: string[]): void {
  if (enabled) channel.say(lines.map(umpireClip))
}

type Names = readonly [string, string]
type Pair = readonly [number, number]

/** Call the score after a point that did not end the game. */
export function announcePoint(points: Pair, server: PlayerSide, names: Names, reason: CallReason, tiebreak = false): void {
  say(pointLines(points, server, names, reason, tiebreak))
}

/** A first serve missed. */
export function announceFault(): void {
  say(FAULT_CALL)
}

/** A serve clipped the net and landed in. */
export function announceLet(second: boolean): void {
  say(letCall(second))
}

/** Call a set won, when the match goes on. */
export function announceSet(winner: PlayerSide, setNumber: number, setScore: Pair, names: Names, reason: CallReason): void {
  say(setLines(winner, setNumber, setScore, names, reason))
}

/** Call a game won, and the games score. */
export function announceGame(winner: PlayerSide, games: Pair, names: Names, reason: CallReason): void {
  say(gameLines(winner, games, names, reason))
}

/** Call the end of the match. */
export function announceMatch(winner: PlayerSide, names: Names): void {
  say(matchLines(winner, names))
}
