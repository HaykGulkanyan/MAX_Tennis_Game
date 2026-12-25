/**
 * Records every voice in the game: npm run voices
 *
 * Reads the list of lines from src/audio/voiceLines.ts, speaks each with the
 * Kokoro neural voice model (Apache-2.0, runs on this computer), trims and
 * levels it, and saves public/voices/<clip id>.m4a. Only missing recordings
 * are made, and ones no longer used are deleted.
 *
 * Needs a Mac (afconvert makes the .m4a files) and the model's package, which
 * is not a dependency of the game:  npm install --no-save kokoro-js
 * (or point KOKORO_DIR at a folder that has it in node_modules).
 *
 * Options: --shard 1/2 records only that share of the lines, so that two can
 * run side by side; --keep-wav <dir> also saves the uncompressed files.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const out = path.join(root, 'public/voices');
const arg = (name) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : null);
const [shard, shards] = (arg('--shard') ?? '1/1').split('/').map(Number);
const keepWav = arg('--keep-wav');

const work = mkdtempSync(path.join(tmpdir(), 'voices-'));
process.on('exit', () => rmSync(work, { recursive: true, force: true }));

const bundle = path.join(work, 'lines.mjs');
await build({ entryPoints: [path.join(root, 'src/audio/voiceLines.ts')], bundle: true, format: 'esm', platform: 'node', outfile: bundle, logLevel: 'error' });
const { allClips, clipId } = await import(pathToFileURL(bundle).href);

mkdirSync(out, { recursive: true });
if (keepWav) mkdirSync(keepWav, { recursive: true });
const clips = allClips();
const wanted = new Set(clips.map((c) => `${clipId(c)}.m4a`));
for (const file of readdirSync(out)) if (file.endsWith('.m4a') && !wanted.has(file)) rmSync(path.join(out, file), { force: true });

const todo = clips.filter((c, i) => i % shards === shard - 1 && !existsSync(path.join(out, `${clipId(c)}.m4a`)));
console.log(`${clips.length} lines, ${todo.length} to record here`);

/** Cut the silence at both ends and bring every voice to the same loudness. */
function master(samples, rate) {
  const loud = (x) => Math.abs(x) > 0.012;
  const first = samples.findIndex(loud);
  const last = samples.findLastIndex(loud);
  if (first < 0) throw new Error('silent');
  const cut = samples.slice(Math.max(0, first - Math.round(rate * 0.03)), last + Math.round(rate * 0.12));
  let sum = 0;
  let count = 0;
  let peak = 0;
  for (const x of cut) {
    peak = Math.max(peak, Math.abs(x));
    if (loud(x)) {
      sum += x * x;
      count += 1;
    }
  }
  const gain = Math.min(0.13 / Math.sqrt(sum / count), 0.89 / peak);
  const fade = Math.round(rate * 0.01);
  return cut.map((x, i) => x * gain * Math.min(1, i / fade, (cut.length - 1 - i) / fade));
}

function wav(samples, rate) {
  const b = Buffer.alloc(44 + samples.length * 2);
  b.write('RIFF', 0);
  b.writeUInt32LE(36 + samples.length * 2, 4);
  b.write('WAVEfmt ', 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(1, 22);
  b.writeUInt32LE(rate, 24);
  b.writeUInt32LE(rate * 2, 28);
  b.writeUInt16LE(2, 32);
  b.writeUInt16LE(16, 34);
  b.write('data', 36);
  b.writeUInt32LE(samples.length * 2, 40);
  samples.forEach((x, i) => b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, x)) * 32767), 44 + i * 2));
  return b;
}

if (todo.length > 0) {
  const require = createRequire(path.join(process.env.KOKORO_DIR ?? root, 'package.json'));
  const { KokoroTTS } = await import(pathToFileURL(require.resolve('kokoro-js')).href);
  const tts = await KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX', { dtype: 'fp32', device: 'cpu' });
  for (const [i, clip] of todo.entries()) {
    const id = clipId(clip);
    const spoken = await tts.generate(clip.text, { voice: clip.voice.id, speed: clip.voice.speed });
    const wavFile = path.join(work, `${id}.wav`);
    const m4a = path.join(work, `${id}.m4a`);
    writeFileSync(wavFile, wav(master(spoken.audio, spoken.sampling_rate), spoken.sampling_rate));
    execFileSync('afconvert', ['-f', 'm4af', '-d', 'aac', '-b', '48000', wavFile, m4a]);
    if (keepWav) writeFileSync(path.join(keepWav, `${id}.wav`), wav(master(spoken.audio, spoken.sampling_rate), spoken.sampling_rate));
    // Moved in whole, so a stopped run never leaves half a file behind.
    renameSync(m4a, path.join(out, `${id}.m4a`));
    console.log(`${i + 1}/${todo.length} ${id} ${clip.voice.id} ${clip.text}`);
  }
}
