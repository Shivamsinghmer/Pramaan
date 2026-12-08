import assert from 'node:assert/strict';
import test from 'node:test';
import { claimsReceipt, receiptGuard } from '../web/voice-filing.mjs';
import { manageCallAudio } from '../web/sarvam-audio.mjs';

test('audio arriving before the bot transcript waits for the database verdict', async () => {
  const guard = receiptGuard(async () => false, () => {});
  guard.callerTurn();
  let released = false;
  const early = guard.playable().then(ok => { released = true; return ok; });
  await Promise.resolve();
  assert.equal(released, false);
  await guard.allow('आपकी शिकायत दर्ज हो गई है।');
  assert.equal(await early, false);
});

test('ordinary replies release early audio without a database request', async () => {
  const guard = receiptGuard(assert.fail, assert.fail);
  guard.callerTurn();
  const early = guard.playable();
  await guard.allow('क्या आप चाहते हैं कि मैं अब यह शिकायत दर्ज करूँ?');
  assert.equal(await early, true);
});

test('a Hindi filing claim holds queued audio and cannot play on a missing record', async () => {
  let release, blocked = 0;
  const guard = receiptGuard(() => new Promise(resolve => { release = resolve; }), () => blocked++);
  const text = guard.allow('आपकी शिकायत दर्ज हो गई है।');
  const audio = guard.playable();
  release(false);
  assert.equal(await text, false);
  assert.equal(await audio, false);
  assert.equal(await guard.playable(), false);
  assert.equal(blocked, 1);
});

test('receipt checks fail closed on outage and allow a verified repeat', async () => {
  const failed = receiptGuard(async () => { throw Error('offline'); }, () => {});
  assert.equal(await failed.allow('Your tracking number is 1234 5678'), false);
  let checks = 0;
  const guard = receiptGuard(async () => { checks++; return true; }, assert.fail);
  assert.equal(await guard.allow('क्या आप नई शिकायत दर्ज करना चाहते हैं?'), true);
  assert.equal(checks, 0);
  assert.equal(await guard.allow('आपका ट्रैकिंग नंबर है एक दो तीन चार पाँच छह सात आठ।'), true);
  assert.equal(await guard.allow('०१२३ ४५६७'), true);
  assert.equal(await guard.playable(), true);
  assert.equal(checks, 1);
  assert.equal(claimsReceipt('कृपया अपना ट्रैकिंग नंबर बताइए।'), false);
});

test('quiet background audio leaves the microphone open', async () => {
  let capture, received;
  const audio = manageCallAudio({start: fn => { capture = fn; }, output() {}});
  await audio.start(pcm => { received = pcm; });
  await audio.output(new Uint8Array(new Int16Array(1600).fill(210).buffer));
  const sample = new Uint8Array([1, 5]);
  capture(sample,1);
  assert.equal(received, sample);
});
