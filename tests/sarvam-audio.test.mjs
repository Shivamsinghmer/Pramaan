import assert from 'node:assert/strict';
import test from 'node:test';
import { manageCallAudio } from '../web/sarvam-audio.mjs';

test('voice playback suppresses microphone echo and resumes listening after playback', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: 1000 });
  let capture;
  const sent = [];
  const audio = manageCallAudio({ start: callback => { capture = callback; }, output() {} });
  await audio.start(pcm => sent.push([...pcm]));
  const mic = new Uint8Array([1, 2]);

  capture(mic, 1);
  await audio.output(new Uint8Array(16_000).fill(12), 16_000);
  capture(mic, 1);
  t.mock.timers.tick(680);
  capture(mic, 1);

  assert.deepEqual(sent, [[1, 2], [0, 0], [1, 2]]);
});

test('an overlapping reply does not erase a caller’s continuing sentence', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: 1000 });
  let capture;
  const sent = [];
  const audio = manageCallAudio({ start: fn => { capture = fn; }, output() {} });
  await audio.start(pcm => sent.push([...pcm]));
  await audio.output(new Uint8Array(32_000).fill(12));
  capture(new Uint8Array([0, 16]), 1);
  t.mock.timers.tick(300);
  capture(new Uint8Array([1, 2]), 1);
  assert.deepEqual(sent, [[0, 16], [1, 2]]);
});

test('remote hangup keeps the final queued chunks playing before cleanup', async t => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 1000 });
  const audio = manageCallAudio({ output() {} });
  await audio.output(new Uint8Array(16_000).fill(12), 16_000);
  let drained = false;
  const finishing = audio.finishPlayback().then(() => { drained = true; });

  t.mock.timers.tick(400);
  await audio.output(new Uint8Array(16_000).fill(12), 16_000);
  t.mock.timers.tick(450);
  await Promise.resolve();
  assert.equal(drained, false);

  t.mock.timers.tick(500);
  await finishing;
  assert.equal(drained, true);
});
