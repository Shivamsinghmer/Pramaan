import assert from 'node:assert/strict';
import test from 'node:test';
import { appendCallLine } from '../web/call-transcript.mjs';
import { manageCallAudio } from '../web/sarvam-audio.mjs';

const greeting = { role: 'bot', content: 'नमस्ते, आप किस बोली में बात करना चाहेंगे?', source: 'audio' };
const text = { ...greeting, source: 'text', content: 'नमस्कार। किस भाषा में बात करें?' };
const transcript = { ...text, source: 'transcript' };
const reply = { role: 'user', source: 'transcript', content: 'अवधी।' };
const question = { role: 'bot', source: 'transcript', content: 'आपकी क्या समस्या है?' };

test('the greeting appears once on audible output, even with leading silence or failed playback', async () => {
  let shown = 0;
  let fail = true;
  const audio = manageCallAudio({ output() { if (fail) throw Error('Playback unavailable'); } }, () => shown++);
  const speech = new Uint8Array(320).fill(12);
  await assert.rejects(audio.output(speech));
  fail = false;
  await audio.output(new Uint8Array(320));
  assert.equal(shown, 0);
  await audio.output(speech);
  await audio.output(speech);
  assert.equal(shown, 1);
});

test('provider text replaces the audio caption and transcript echoes do not duplicate the opening', () => {
  for (const events of [[greeting,text,transcript], [text,greeting,transcript], [transcript,greeting]]) {
    assert.deepEqual(events.reduce(appendCallLine, []), [transcript]);
  }
  assert.deepEqual([text,reply,transcript,question].reduce(appendCallLine, []), [transcript,reply,question]);
});

test('caller-first conversations and subsequent assistant turns keep their order', () => {
  assert.deepEqual([text,question].reduce(appendCallLine, []), [text,question]);
  assert.deepEqual([reply,greeting,question].reduce(appendCallLine, []), [reply,question]);
  assert.deepEqual([greeting,reply,question].reduce(appendCallLine, []), [greeting,reply,question]);
});
