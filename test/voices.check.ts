/**
 * The voices, headless: everybody in the story has a voice, every line has
 * its recording, and the umpire only ever uses recorded calls.
 */
import { existsSync, readdirSync, statSync } from 'node:fs';
import { allClips, clipId, gameLines, hasVoice, matchLines, pointLines, setLines, storyClip, umpireClip } from '../src/audio/voiceLines';
import { SCENES } from '../src/story/scenes';
import type { Line } from '../src/story/types';

let failures = 0;
const check = (label: string, ok: boolean, detail = '') => {
  if (!ok) failures += 1;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}${ok || !detail ? '' : ` — ${detail}`}`);
};

const walk = (lines: Line[]): Line[] => lines.flatMap((l) => [l, ...(l.choices ?? []).flatMap((c) => walk(c.reply ?? []))]);
const lines = SCENES.flatMap((s) => walk(s.lines));
const mute = [...new Set(lines.map((l) => l.who))].filter((who) => who !== 'you' && !hasVoice(who));
check('every speaker has a voice', mute.length === 0, mute.join(', '));

const unsayable = lines.flatMap((l) => storyClip(l)?.text ?? []).filter((t) => t.includes('{') || /^\W|^$/.test(t));
check('no spoken line needs your name', unsayable.length === 0, unsayable.join(' | '));

const clips = allClips();
const ids = new Set(clips.map(clipId));
check('every line has an id of its own', ids.size === new Set(clips.map((c) => JSON.stringify(c))).size);

const dir = 'public/voices';
const missing = clips.filter((c) => !existsSync(`${dir}/${clipId(c)}.m4a`));
check(`all ${clips.length} recordings exist`, missing.length === 0, `${missing.length} missing, e.g. "${missing[0]?.text}" (npm run voices)`);
const files = readdirSync(dir).filter((f) => f.endsWith('.m4a'));
const spare = files.filter((f) => !ids.has(f.replace('.m4a', '')));
check('no unused recordings', spare.length === 0, spare.join(', '));
const tiny = files.filter((f) => statSync(`${dir}/${f}`).size < 1500);
check('no empty recordings', tiny.length === 0, tiny.join(', '));

// Every call of a match, for names in the collection and names typed by hand.
const uncalled = new Set<string>();
const heard = (call: string[]) => call.filter((t) => !ids.has(clipId(umpireClip(t)))).forEach((t) => uncalled.add(t));
for (const names of [['Leo Brandt', 'max'], ['Computer', 'Somebody Else'], ['', 'Nia Okafor']] as const) {
  for (const side of [0, 1] as const) {
    for (let a = 0; a <= 9; a++) {
      for (let b = 0; b <= 9; b++) {
        if (a + b > 0) heard(pointLines([a, b], side, names, 'out', true));
        if (a + b > 0 && ((a <= 3 && b <= 3) || (a >= 3 && b >= 3 && a + b === 7))) heard(pointLines([a, b], side, names, 'net'));
        if (a + b > 0 && a <= 7 && b <= 7) heard(gameLines(side, [a, b], names, 'double-fault'));
        if (a + b > 0 && a <= 7 && b <= 7) heard(setLines(side, 1 + (a % 5), [a, b], names, null));
      }
    }
    heard(matchLines(side, names));
  }
}
check('the umpire has a recording for every call', uncalled.size === 0, [...uncalled].slice(0, 5).join(' | '));

if (failures > 0) {
  console.log(`${failures} failed`);
  process.exit(1);
}
