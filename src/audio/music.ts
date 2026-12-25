/**
 * The original soundtrack, composed in code and played with WebAudio.
 *
 * `compose(mood, bar)` is the score: a pure function from a bar number to its
 * notes. `playBar` turns notes into sound on any audio context, which is also
 * how the levels are measured without playing anything out loud. The conductor
 * at the bottom schedules bars a little ahead of time and changes the music
 * when the game changes mood.
 */

import { musicOutput } from './sfx';

export const MOODS = ['title', 'career', 'scene', 'entrance', 'victory', 'defeat'] as const;
export type Mood = (typeof MOODS)[number];

export type Instrument = 'pad' | 'bass' | 'pluck' | 'lead' | 'kick' | 'snare' | 'hat';
export type Note = { on: Instrument; beat: number; beats: number; midi: number; vel: number };

type Piece = {
  bpm: number;
  /** Chords as midi notes, root first; one per bar. */
  chords: number[][];
  /** Bars to play; null loops. */
  length: number | null;
};

const PIECES: Record<Mood, Piece> = {
  // D minor climbing to F and C: the road.
  title: { bpm: 100, chords: [[50, 57, 62, 65], [46, 58, 62, 65], [53, 57, 60, 65], [48, 55, 60, 64]], length: null },
  // Warm sevenths, for the days between matches.
  career: { bpm: 86, chords: [[45, 60, 64, 67], [41, 60, 64, 69], [48, 59, 64, 67], [43, 59, 62, 69]], length: null },
  scene: { bpm: 64, chords: [[41, 60, 64, 69], [48, 59, 64, 67], [45, 60, 64, 67], [43, 59, 62, 67]], length: null },
  entrance: { bpm: 120, chords: [[50, 57, 62, 65], [50, 57, 62, 65], [46, 58, 62, 65], [45, 57, 61, 64]], length: 4 },
  victory: { bpm: 116, chords: [[53, 60, 65, 69], [58, 62, 65, 70], [48, 60, 64, 67], [53, 60, 65, 69]], length: 4 },
  defeat: { bpm: 68, chords: [[50, 57, 62, 65], [46, 58, 62, 65], [50, 57, 62, 65]], length: 3 },
};

/** Eight-bar melodies as [bar, beat, beats, midi]. */
const MELODY: Partial<Record<Mood, [number, number, number, number][]>> = {
  title: [
    [0, 0, 1.5, 74], [0, 1.5, 0.5, 72], [0, 2, 2, 69], [1, 0, 1.5, 70], [1, 1.5, 0.5, 69], [1, 2, 2, 65],
    [2, 0, 1, 69], [2, 1, 1, 72], [2, 2, 2, 77], [3, 0, 3, 76], [3, 3, 1, 72],
    [4, 0, 1.5, 74], [4, 1.5, 0.5, 77], [4, 2, 2, 81], [5, 0, 2, 79], [5, 2, 2, 77], [6, 0, 1, 77], [6, 1, 1, 76], [6, 2, 2, 72], [7, 0, 4, 74],
  ],
  career: [
    [0, 1, 1, 76], [0, 2, 2, 72], [1, 1, 1, 74], [1, 2, 2, 69], [2, 1, 1, 71], [2, 2, 1, 72], [2, 3, 1, 74], [3, 0, 3, 71],
    [4, 1, 1, 76], [4, 2, 2, 79], [5, 1, 1, 77], [5, 2, 2, 72], [6, 0, 2, 71], [6, 2, 2, 67], [7, 0, 3, 69],
  ],
  victory: [
    [0, 0, 0.5, 72], [0, 0.5, 0.5, 72], [0, 1, 1, 77], [0, 2, 2, 81], [1, 0, 1, 82], [1, 1, 1, 81], [1, 2, 2, 77],
    [2, 0, 1, 79], [2, 1, 1, 76], [2, 2, 2, 84], [3, 0, 4, 81],
  ],
  defeat: [[0, 0, 2, 69], [0, 2, 2, 65], [1, 0, 2, 67], [1, 2, 2, 62], [2, 0, 4, 62]],
};

export const beatsPerBar = 4;
export const barSeconds = (mood: Mood) => (beatsPerBar * 60) / PIECES[mood].bpm;
export const barsIn = (mood: Mood) => PIECES[mood].length;

/** The notes of one bar. Loops build up over eight bars, sing for eight, then breathe for eight. */
export function compose(mood: Mood, bar: number): Note[] {
  const piece = PIECES[mood];
  if (piece.length !== null && bar >= piece.length) return [];
  const chord = piece.chords[bar % piece.chords.length];
  const notes: Note[] = [];
  const add = (on: Instrument, beat: number, beats: number, midi: number, vel: number) => notes.push({ on, beat, beats, midi, vel });

  for (const midi of chord.slice(1)) add('pad', 0, 4, midi, mood === 'scene' ? 0.5 : 0.4);

  const section = piece.length === null ? Math.floor(bar / 8) % 3 : 1;
  const drive = mood === 'title' ? section !== 2 : mood === 'entrance' || mood === 'victory';

  if (mood === 'scene' || mood === 'defeat') add('bass', 0, 4, chord[0], 0.4);
  else if (drive) for (let i = 0; i < 8; i++) add('bass', i / 2, 0.45, chord[0] - (i % 4 === 3 ? 0 : 12), i % 2 ? 0.45 : 0.65);
  else {
    add('bass', 0, 1.5, chord[0] - (chord[0] > 45 ? 12 : 0), 0.6);
    add('bass', 2.5, 1, chord[0] - (chord[0] > 45 ? 12 : 0), 0.45);
  }

  // The plucked figure walks the chord, starting somewhere new each bar.
  if (mood === 'title' || mood === 'career') {
    for (let i = 0; i < 8; i++) {
      if (mood === 'career' && (i + bar) % 4 === 3) continue;
      add('pluck', i / 2, 0.5, chord[1 + ((i * 2 + bar) % 3)] + (i % 4 === 2 ? 12 : 0), i % 2 ? 0.28 : 0.4);
    }
  }
  if (mood === 'scene' && bar % 2 === 1) add('pluck', 2, 2, chord[2] + 12, 0.25);

  if (section === 1) {
    for (const [b, beat, beats, midi] of MELODY[mood] ?? []) {
      if (b === (piece.length === null ? bar % 8 : bar)) add('lead', beat, beats, midi, 0.5);
    }
  }

  if (drive) {
    for (const beat of [0, 1, 2, 3]) add('kick', beat, 0.3, 36, 0.8);
    add('snare', 1, 0.2, 38, 0.5);
    add('snare', 3, 0.2, 38, 0.5);
    for (let i = 0; i < 4; i++) add('hat', i + 0.5, 0.1, 42, 0.3);
    // A roll into the last bar of the walk-on.
    if (mood === 'entrance' && bar === 3) for (let i = 0; i < 8; i++) add('snare', 2 + i / 4, 0.1, 38, 0.2 + i * 0.06);
  } else if (mood === 'career' && section !== 0) {
    add('kick', 0, 0.3, 36, 0.5);
    add('kick', 2.5, 0.3, 36, 0.4);
    add('snare', 2, 0.15, 38, 0.18);
  }
  return notes;
}

const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

/** Schedule one bar at time `t`. Every node stops by itself. */
export function playBar(c: BaseAudioContext, out: AudioNode, noise: AudioBuffer, mood: Mood, bar: number, t: number): void {
  const beat = 60 / PIECES[mood].bpm;
  for (const n of compose(mood, bar)) {
    const at = t + n.beat * beat;
    const len = n.beats * beat;
    const gain = c.createGain();
    gain.connect(out);
    const run = (source: AudioScheduledSourceNode, through: AudioNode, end: number) => {
      source.connect(through);
      source.start(at);
      source.stop(end);
      source.onended = () => {
        source.disconnect();
        gain.disconnect();
      };
    };
    const shape = (peak: number, attack: number, release: number) => {
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.linearRampToValueAtTime(peak, at + attack);
      gain.gain.setValueAtTime(peak, Math.max(at + attack, at + len - 0.02));
      gain.gain.exponentialRampToValueAtTime(0.0001, at + len + release);
    };
    const decay = (peak: number, seconds: number) => {
      gain.gain.setValueAtTime(peak, at);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + seconds);
    };
    const tone = (type: OscillatorType, detune = 0, midi = n.midi) => {
      const o = c.createOscillator();
      o.type = type;
      o.frequency.value = hz(midi);
      o.detune.value = detune;
      return o;
    };
    const filter = (type: BiquadFilterType, freq: number) => {
      const f = c.createBiquadFilter();
      f.type = type;
      f.frequency.value = freq;
      f.connect(gain);
      return f;
    };

    if (n.on === 'pad') {
      shape(n.vel * 0.1, Math.min(0.5, len / 3), 0.5);
      const f = filter('lowpass', 950);
      for (const d of [-7, 7]) run(tone('sawtooth', d), f, at + len + 0.55);
    } else if (n.on === 'bass') {
      shape(n.vel * 0.3, 0.01, 0.08);
      run(tone('triangle'), filter('lowpass', 500), at + len + 0.1);
    } else if (n.on === 'pluck') {
      decay(n.vel * 0.22, 0.55);
      run(tone('triangle'), filter('lowpass', 2600), at + 0.6);
    } else if (n.on === 'lead') {
      shape(n.vel * 0.17, 0.04, 0.25);
      const f = filter('lowpass', 1900);
      for (const d of [-4, 5]) run(tone('sawtooth', d), f, at + len + 0.3);
    } else if (n.on === 'kick') {
      decay(n.vel * 0.55, 0.22);
      const o = tone('sine');
      o.frequency.setValueAtTime(130, at);
      o.frequency.exponentialRampToValueAtTime(42, at + 0.12);
      run(o, gain, at + 0.25);
    } else {
      const snare = n.on === 'snare';
      decay(n.vel * (snare ? 0.3 : 0.16), snare ? 0.16 : 0.05);
      const s = c.createBufferSource();
      s.buffer = noise;
      run(s, filter(snare ? 'bandpass' : 'highpass', snare ? 1900 : 7500), at + 0.2);
    }
  }
}

// --- The conductor -----------------------------------------------------------

const LOOK_AHEAD = 0.6;

let wanted: Mood | null = null;
let current: { mood: Mood; bus: GainNode; bar: number; nextAt: number } | null = null;
let timer: number | null = null;

function fadeOut(c: AudioContext, bus: GainNode, seconds: number): void {
  bus.gain.cancelScheduledValues(c.currentTime);
  bus.gain.setTargetAtTime(0, c.currentTime, seconds / 3);
  window.setTimeout(() => bus.disconnect(), seconds * 1000 + 400);
}

function tick(): void {
  try {
    const output = musicOutput();
    // Nothing plays before the first click, or in a hidden tab.
    if (!output || document.hidden) return;
    const { ctx, bus, noise } = output;
    if (current && current.mood !== wanted) {
      fadeOut(ctx, current.bus, 1);
      current = null;
    }
    if (!wanted) return;
    if (!current) {
      const own = ctx.createGain();
      own.gain.setValueAtTime(0.0001, ctx.currentTime);
      own.gain.linearRampToValueAtTime(1, ctx.currentTime + 0.5);
      own.connect(bus);
      current = { mood: wanted, bus: own, bar: 0, nextAt: ctx.currentTime + 0.08 };
    }
    // Back from a hidden tab: carry on from now rather than catching up.
    if (current.nextAt < ctx.currentTime) current.nextAt = ctx.currentTime + 0.05;
    while (current.nextAt < ctx.currentTime + LOOK_AHEAD) {
      playBar(ctx, current.bus, noise, current.mood, current.bar, current.nextAt);
      current.nextAt += barSeconds(current.mood);
      current.bar += 1;
    }
  } catch {
    // Music is never worth interrupting the game for.
  }
}

/** Change the music; null fades it out. Asking for what already plays changes nothing. */
export function setMusic(mood: Mood | null): void {
  wanted = mood;
  if (timer === null && mood && typeof window !== 'undefined') timer = window.setInterval(tick, 200);
  tick();
}
