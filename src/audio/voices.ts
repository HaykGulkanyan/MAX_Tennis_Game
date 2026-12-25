/**
 * Plays the recorded voices: story dialogue and the chair umpire. Each is a
 * channel of its own, saying one thing at a time. A recording that is missing
 * or refused is skipped silently; subtitles and the scoreboard carry
 * everything that is said.
 */

import { clipId } from './voiceLines';
import type { Clip } from './voiceLines';

const urlOf = (clip: Clip) => `${import.meta.env.BASE_URL}voices/${clipId(clip)}.m4a`;

/** How long a recording may stand still before it is skipped. */
const STALL_MS = 2500;

/** How loud every voice is, 0..1. */
let volume = 1;
export function setVoiceVolume(next: number): void {
  volume = Math.min(1, Math.max(0, Number.isFinite(next) ? next : 1));
}

export class VoiceChannel {
  private playing: HTMLAudioElement | null = null;
  /** Changes with every new line, so a finished old one cannot carry on. */
  private turn = 0;

  /** Say these clips in order, replacing whatever was being said. */
  say(clips: Clip[], onEnd?: () => void): void {
    this.stop();
    const turn = this.turn;
    // Loaded together, so the parts of one call follow without a gap.
    const queue = clips.map((clip) => {
      const audio = new Audio(urlOf(clip));
      audio.preload = 'auto';
      return audio;
    });
    const next = () => {
      if (turn !== this.turn) return;
      const audio = queue.shift() ?? null;
      this.playing = audio;
      if (!audio) {
        onEnd?.();
        return;
      }
      audio.volume = volume;
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        window.clearInterval(watch);
        next();
      };
      // Playback can stall without an error (no audio device, a lost
      // connection). Move on rather than hold up the scene.
      let last = -1;
      const watch = window.setInterval(() => {
        if (turn !== this.turn) window.clearInterval(watch);
        else if (audio.currentTime === last) finish();
        last = audio.currentTime;
      }, STALL_MS);
      audio.onended = finish;
      audio.onerror = finish;
      audio.play().catch(finish);
    };
    next();
  }

  stop(): void {
    this.turn += 1;
    this.playing?.pause();
    this.playing = null;
  }
}

/** Fetch a recording ahead of time, so the next line starts at once. */
export function preloadClip(clip: Clip): void {
  void fetch(urlOf(clip)).catch(() => {});
}
