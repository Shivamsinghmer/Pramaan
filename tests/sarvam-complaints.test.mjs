import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { after, test } from 'node:test';

// Keep test complaints away from the resident database.
delete process.env.DATABASE_URL;
const tempParent = resolve(tmpdir());
const dataDir = await mkdtemp(join(tempParent, 'pramaan-voice-test-'));
process.env.PRAMAAN_DATA_DIR = dataDir;
process.env.PRAMAAN_TRACKING_PIN_KEY = randomBytes(32).toString('hex');

const { store } = await import('../server/store.mjs');
const { serveApi } = await import('../server/api.mjs');
const { sarvamComplaintResponse } = await import('../server/sarvam-complaints.mjs');
after(async () => {
  await store.close();
  if (dirname(resolve(dataDir)) === tempParent) await rm(dataDir, { recursive: true, force: true });
});

const draft = {
  description: 'Garbage collection stopped several days ago.',
  locationText: 'गोविंद नगर',
  language: 'hi',
  detailsJson: JSON.stringify({ when: 'Several days ago' }),
};

test('Sarvam reviews without filing and requires explicit confirmation', async () => {
  const reviewed = await sarvamComplaintResponse('review', draft);
  assert.equal(reviewed.status, 200);
  assert.match(reviewed.data.guidance, /Govind Nagar/);
  assert.doesNotMatch(reviewed.data.guidance, /\bwhen\b/);
  assert.equal((await sarvamComplaintResponse('file', { ...draft, interactionId: 'call-1', confirmed: false })).status, 400);
  assert.equal((await sarvamComplaintResponse('file', { ...draft, interactionId: 'call-1', confirmed: 'False' })).status, 400);
  assert.equal((await store.query('SELECT * FROM pramaan_complaints')).rows.length, 0);
});

test('Sarvam filing is idempotent and lookup requires the matching PIN', async () => {
  const request = { ...draft, interactionId: 'test/call-2', confirmed: true };
  const [first, retry] = await Promise.all([
    sarvamComplaintResponse('file', request),
    sarvamComplaintResponse('file', { ...request, confirmed: 'True', placeId: null, detailsJson: null }),
  ]);
  assert.equal(first.status, 200);
  assert.deepEqual(retry, first);
  assert.match(first.data.reference, /^\d{8}$/);
  assert.match(first.data.pin, /^\d{8}$/);
  const wrongPin = (first.data.pin[0] === '0' ? '1' : '0') + first.data.pin.slice(1);
  const invalid = await sarvamComplaintResponse('status', { ...first.data, pin: wrongPin });
  assert.match(invalid.data.update, /could not be verified/);
  assert.equal(invalid.data.lastUpdatedAt, '');
  const verified = await sarvamComplaintResponse('status', first.data);
  assert.equal(verified.data.update, 'Queued for review');
  assert.match(verified.data.lastUpdatedAt, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal((await store.query('SELECT * FROM pramaan_complaints')).rows.length, 1);
});

test('receipt checks only confirm a committed, recent complaint for this interaction', async () => {
  const interactionId = 'abcdefgh/20261208-12:00:00-12345678';
  const check = async id => (await serveApi(new Request('https://pramaan.test/api/sarvam/filing-check', {
    method:'POST', body:JSON.stringify({interactionId:id}),
  }))).json();
  assert.deepEqual(await check(interactionId), {saved:false});
  const request = {...draft, interactionId, confirmed:true};
  const {data} = await sarvamComplaintResponse('file',request);
  assert.deepEqual(await check(interactionId), {saved:true});
  assert.deepEqual(await check(interactionId + 'x'), {saved:false});
  await assert.rejects(sarvamComplaintResponse('file',{...request,locationText:'Kakadeo'}), {status:409});
  await store.query(`UPDATE pramaan_complaints SET data=data || '{"createdAt":"2020-01-01T00:00:00Z"}'
    WHERE id=(SELECT complaint_id FROM pramaan_voice_receipts WHERE reference=$1)`,[data.reference]);
  assert.deepEqual(await check(interactionId), {saved:false});
  await assert.rejects(sarvamComplaintResponse('file',request), {status:409});
});
