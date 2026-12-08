// Offline fixtures only. From the project root:
// npm install --ignore-scripts --no-audit --no-fund --prefix work/audio @echogarden/espeak-ng-emscripten@0.3.5
// Set FFMPEG_PATH to an ffmpeg executable with libopus when it is not on PATH.
// node eval/audio-generate.mjs [--topic sole-handpump-dry] [--language Bhojpuri]
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import engine from '../work/audio/node_modules/@echogarden/espeak-ng-emscripten/espeak-ng.js';
import { cases as infrastructure } from './up-infrastructure.mjs';
import { cases as community } from './up-community.mjs';
import { cases as jurisdiction } from './up-jurisdiction.mjs';

const { values: args } = parseArgs({ options: { topic: { type: 'string' }, language: { type: 'string' } } });
const languages = ['Hindi','Awadhi','Bhojpuri','Braj','Bundeli','Kannauji','Urdu'];
const topics = [...infrastructure, ...community, ...jurisdiction];
const folder = 'work/audio';
mkdirSync(folder, { recursive: true });
const bundled = 'work/voice-note-encoder/package/ffmpeg.exe';
const ffmpeg = process.env.FFMPEG_PATH || (existsSync(bundled) ? bundled : 'ffmpeg');
const library = await engine();
const voice = new library.eSpeakNGWorker();
const sha = data => createHash('sha256').update(data).digest('hex');

function render(name, text, lang) {
  // Regional scripts are spoken by the Hindi synthesizer. No accent fidelity is implied.
  const speaker = lang === 'Urdu' ? 'ur' : 'hi';
  assert.equal(voice.set_voice('', speaker), 0, 'Voice unavailable: ' + speaker);
  voice.rate = 145;
  const blocks = [];
  voice.synthesize(text, samples => { blocks.push(Buffer.from(samples.buffer, samples.byteOffset, samples.byteLength)); });
  const base = folder + '/' + name;
  execFileSync(ffmpeg, [
    '-nostdin', '-hide_banner', '-loglevel', 'error', '-y', '-f', 's16le', '-ar', String(voice.samplerate),
    '-ac', '1', '-i', 'pipe:0', '-ar', '16000', '-ac', '1', '-c:a', 'pcm_s16le', base + '.wav',
    '-ar', '48000', '-ac', '1', '-c:a', 'libopus', '-application', 'voip', '-b:a', '32k', base + '.ogg',
  ], { input: Buffer.concat(blocks), windowsHide: true });
  const ogg = readFileSync(base + '.ogg');
  assert.ok(ogg.toString('ascii', 0, 4) === 'OggS' && ogg.includes('OpusHead') && ogg.length > 1000, name);
  const wav = readFileSync(base + '.wav');
  assert.equal(wav.readUInt32LE(24), 16000);
  assert.equal(wav.readUInt16LE(22), 1);
  assert.equal(wav.readUInt16LE(34), 16);
  const start = wav.indexOf('data', 36) + 8;
  assert.ok(start > 43 && wav.readUInt32LE(start - 4) === wav.length - start);
  const duration = (wav.length - start) / 32000;
  const header = ogg.indexOf('OpusHead');
  const end = ogg.lastIndexOf('OggS');
  assert.equal(ogg[header + 9], 1, name + ' not mono');
  assert.ok(end > header && (ogg[end + 5] & 4), name + ' unfinished Opus stream');
  const opusDuration = (Number(ogg.readBigUInt64LE(end + 6)) - ogg.readUInt16LE(header + 10)) / 48000;
  assert.ok(Math.abs(opusDuration - duration) < 0.01, name + ' audio length mismatch');
  let sum = 0;
  for (let i = start; i < wav.length; i += 2) sum += wav.readInt16LE(i) ** 2;
  const rms = Math.sqrt(sum / (duration * 16000));
  assert.ok(duration > 0.5 && duration <= 30 && rms > 100, name + ' invalid duration or signal');
  return { speaker, duration, rms: Math.round(rms), oggSha256: sha(ogg), wavSha256: sha(wav), textSha256: sha(text) };
}

render('register', 'मुझे नई शिकायत दर्ज करनी है।', 'Hindi');
render('locality', 'गोविंद नगर, कानपुर नगर।', 'Hindi');
const results = [];
for (const [topic, , , , ...texts] of topics) {
  if (args.topic && args.topic !== topic) continue;
  for (const [i, language] of languages.entries()) {
    if (args.language && args.language !== language) continue;
    const name = topic + '-' + language;
    results.push({ topic, language, name, ...render(name, texts[i], language) });
  }
  if (results.length % 70 === 0) console.log('Generated', results.length);
}
assert.ok(results.length);
const filtered = args.topic || args.language;
if (!filtered) assert.equal(results.length, 700);
const manifest = {
  synthetic: true, engine: '@echogarden/espeak-ng-emscripten@0.3.5', corpusSha256: sha(JSON.stringify(topics)),
  limitation: 'Hindi speech proxy for all Devanagari inputs. Urdu engine for Urdu. No native dialect or microphone coverage.',
  results,
};
writeFileSync(folder + (filtered ? '/subset.json' : '/manifest.json'), JSON.stringify(manifest, null, 2));
console.log(results.length, 'synthetic samples checked. Total seconds', Math.round(results.reduce((n, r) => n + r.duration, 0)));
