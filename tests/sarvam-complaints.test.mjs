import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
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

test('an interrupted Hindi filing retried in English recovers the original committed receipt once', async () => {
  const original = { interactionId:'call-translated', confirmed:true, language:'hi',
    description:'एक हफ्ते से पानी की सप्लाई नहीं आ रही है।',
    locationText:'दबौली, कानपुर, दुर्गा मंदिर के सामने वाली गली' };
  const translated = { ...original, language:'en', description:'No water supply for a week.',
    locationText:'Lane opposite Durga Temple, Daboli, Kanpur' };
  const first = await sarvamComplaintResponse('file',original);
  assert.equal(first.status,200);
  assert.deepEqual(await sarvamComplaintResponse('file',translated),first);
  for (const change of [
    {locationText:'Lane opposite Durga Temple, Barra, Kanpur'},
    {locationText:'Lane near Durga Temple, Daboli, Kanpur'},
    {description:'The street has no electricity.'},
    {description:'Dirty water is coming from the tap.'},
    {language:'hi'},
  ]) await assert.rejects(sarvamComplaintResponse('file',{...translated,...change}),{status:409});
  const {rows} = await store.query(`SELECT c.data FROM pramaan_voice_receipts v
    JOIN pramaan_complaints c ON c.id=v.complaint_id WHERE v.interaction_id=$1`,[original.interactionId]);
  assert.equal(rows.length,1);
  assert.equal(rows[0].data.description,original.description);
  assert.equal(rows[0].data.locationText,original.locationText);
  await store.query(`UPDATE pramaan_complaints SET data=data || jsonb_build_object('createdAt',$1::text)
    WHERE id=$2`,[new Date(Date.now()-30_000).toISOString(),rows[0].data.id]);
  await assert.rejects(sarvamComplaintResponse('file',translated),{status:409});
  assert.deepEqual(await sarvamComplaintResponse('file',original),first);
});

test('a paraphrased Hindi retry with the same interview answers recovers only that call’s receipt', async () => {
  const details = { sanitationAsset:'सड़क पर कूड़ा', sanitationImpact:'रास्ता बंद', when:'दो दिन से' };
  const first = { interactionId:'call-paraphrase', confirmed:true, language:'hi',
    description:'कूड़े से रास्ता बंद हो गया है।', locationText:'कोयला नगर, हनुमान मंदिर के पास',
    detailsJson:JSON.stringify(details) };
  const retry = {...first,description:'कूड़े की वजह से रास्ता बंद हो गया है।'};
  const receipt = await sarvamComplaintResponse('file',first);
  assert.equal(receipt.status,200);
  assert.deepEqual(await sarvamComplaintResponse('file',retry),receipt);
  for (const change of [
    {detailsJson:JSON.stringify({...details,when:'एक महीने से'})},
    {locationText:'बर्रा'}, {description:'बिजली बंद है।'}, {detailsJson:'{}'},
  ]) await assert.rejects(sarvamComplaintResponse('file',{...retry,...change}),{status:409});
});

test('a fresh voice receipt link cannot redirect an existing private Telegram destination',async()=>{
  const {sendTurn}=await import('../server/complaints.mjs');
  const {issueTelegramReceipt,redeemTelegramReceipt}=await import('../server/telegram-receipts.mjs');
  const {data:{reference,pin}}=await sarvamComplaintResponse('file',{...draft,confirmed:true,interactionId:'link-safety'});
  const session='web:'+randomUUID();
  await sendTurn(session,randomUUID(),'','track');
  await sendTurn(session,randomUUID(),reference,'');
  await sendTurn(session,randomUUID(),'','',{voicePin:pin});
  const link=async(chat)=>redeemTelegramReceipt(chat,randomUUID(),(await issueTelegramReceipt(session,reference)).slice(8),false);
  assert.equal((await link('telegram:555')).webTracking,true);
  assert.equal((await link('telegram:666')).webTracking,undefined);
  assert.equal((await link('telegram:555')).webTracking,true);
  const {rows:[r]}=await store.query(`SELECT data->>'contact' AS chat FROM pramaan_complaints c
    JOIN pramaan_voice_receipts v ON v.complaint_id=c.id WHERE v.reference=$1`,[reference]);
  assert.equal(r.chat,'telegram:555');
});
test('phone and web status checks share a PIN attempt limit without blocking filing retries',async()=>{
  const request={...draft,confirmed:true,interactionId:'shared-limit'};
  const receipt=await sarvamComplaintResponse('file',request);
  const {reference,pin}=receipt.data;
  const wrong=pin==='11111111'?'22222222':'11111111';
  for(let i=0;i<5;i++) await sarvamComplaintResponse('status',{reference,pin:wrong});
  assert.equal((await sarvamComplaintResponse('status',{reference,pin})).data.lastUpdatedAt,'');
  assert.deepEqual(await sarvamComplaintResponse('file',request),receipt);
  await store.query('UPDATE pramaan_voice_lookup_limits SET resets_at=0 WHERE reference=$1',[reference]);
  assert.ok((await sarvamComplaintResponse('status',{reference,pin})).data.lastUpdatedAt);
});

test('optional Telegram copies are read-only, revocable and never double count a reminder',async()=>{
  const {sendTurn}=await import('../server/complaints.mjs');
  const {issueTelegramReceipt,redeemTelegramReceipt}=await import('../server/telegram-receipts.mjs');
  const {runFollowups,telegramFeedback,day}=await import('../server/followups.mjs');
  const {data:{reference,pin}}=await sarvamComplaintResponse('file',{...draft,confirmed:true,interactionId:'extra-channel'});
  const session='web:'+randomUUID();
  const issue=mode=>issueTelegramReceipt(session,reference,mode);
  const redeem=(token,chat)=>redeemTelegramReceipt(chat,randomUUID(),token.slice(8),false);
  assert.equal(await issue('copy'),null);
  await sendTurn(session,randomUUID(),'','track');
  await sendTurn(session,randomUUID(),reference,'');
  await sendTurn(session,randomUUID(),'','',{voicePin:pin});
  assert.equal(await issue('copy'),null);
  const original='telegram:8801',extra='telegram:8802';
  await redeem(await issue('primary'),original);
  const cancelled=await issue('copy');
  await issue('remove');
  assert.ok(!(await redeem(cancelled,extra)).text.includes(reference));
  assert.ok(!(await redeem(await issue('copy'),original)).text.includes(reference));
  const token=await issue('copy');
  assert.ok((await redeem(token,extra)).text.includes(reference));
  assert.ok(!(await redeem(token,'telegram:8803')).text.includes(reference));
  assert.equal(await issue('copy'),null);
  const {rows:[r]}=await store.query('SELECT complaint_id FROM pramaan_voice_receipts WHERE reference=$1',[reference]);
  const due=Date.now()+100*day;
  const sent=[];
  const send=(chat,prompt)=>sent.push({chat,prompt});
  const run=(i,deliver=send)=>runFollowups(deliver,due+i*day,1,r.complaint_id);
  assert.equal((await run(0)).sent,1);
  assert.deepEqual(sent.map(s=>s.chat),[original,extra]);
  assert.equal(sent[1].prompt.choices,undefined);
  assert.match((await telegramFeedback(extra,sent[0].prompt.choices[0])).text,/no longer active/);
  assert.equal((await run(1,(chat,q)=>{if(chat===extra) throw Error('blocked');send(chat,q);})).sent,1);
  assert.equal((await run(1)).sent,0);
  assert.deepEqual(await issue('remove'),{removed:true});
  await run(2);
  assert.deepEqual(sent.map(s=>s.chat),[original,extra,original,original]);
  assert.match(sent.at(-1).prompt.text,/3\/5/);
});
