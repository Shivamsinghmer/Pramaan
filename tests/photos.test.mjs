import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID, createHash, randomBytes } from 'node:crypto';
import sharp from 'sharp';

delete process.env.DATABASE_URL;
const dir=await mkdtemp(join(tmpdir(),'pramaan-photos-'));
process.env.PRAMAAN_DATA_DIR=dir;
process.env.TELEGRAM_BOT_TOKEN='10000:fake_test_token_for_local_verification';
const keys={};
process.env.PRAMAAN_STAFF=JSON.stringify(['head','city-water','city-power'].map(desk=>{
  keys[desk]=randomBytes(32).toString('hex');
  return {id:desk+'-photo',desk,hash:createHash('sha256').update(keys[desk]).digest('hex')};
}));
const {serveApi}=await import('../server/api.mjs');
const {store}=await import('../server/store.mjs');
const {telegramResponse}=await import('../server/telegram.mjs');
const {scanPhoto,privatePhotoText}=await import('../server/photos.mjs');
const {complaintUpdate}=await import('../server/complaints.mjs');
after(async()=>{await store.close();await rm(dir,{recursive:true,force:true});});

async function api(path,body,status=200,desk) {
  const res=await serveApi(new Request('https://local.test/api/'+path,{method:'POST',
    headers:desk?{authorization:'Bearer '+keys[desk]}:{},body:JSON.stringify(body)}));
  const result=await res.json();
  assert.equal(res.status,status,typeof result==='string'?result:'Unexpected status');
  return result;
}
const chat=(session,message,action='')=>api('chat',{session,requestId:randomUUID(),message,action});
const attach=(session,data,status=200,requestId=randomUUID())=>api('chat/photo',{session,requestId,photo:data?.toString('base64')??null},status);
const snapshot=async text=>{
  const letters=await sharp({text:{text,font:'Arial 42'}}).flatten({background:'white'}).png().toBuffer();
  return sharp(letters).extend({top:90,bottom:90,left:50,right:50,background:'white'}).withMetadata().jpeg().toBuffer();
};
const draft=async(description='The handpump is dry')=>{
  const session=randomUUID();
  await chat(session,description);
  let reply=await chat(session,'Govind Nagar');
  assert.equal(reply.question,'site');
  for (let i=0;i<3 && reply.question;i++) {
    assert.ok(['site','timing','impact'].includes(reply.question));
    reply=await chat(session,'skip');
  }
  assert.ok(reply.actions?.includes('submit'));
  return session;
};

test('bad formats, blank frames, size and visible private text are rejected',async()=>{
  await assert.rejects(scanPhoto(Buffer.from('<svg/>')), {status:422});
  await assert.rejects(scanPhoto(Buffer.alloc(2097153)),{status:413});
  await assert.rejects(scanPhoto(await sharp({create:{width:300,height:200,channels:3,background:'black'}}).png().toBuffer()),/detail/);
  assert.ok(privatePhotoText('मोबाइल ९८७६५ ४३२१०'));
  await assert.rejects(scanPhoto(await snapshot('Mobile 9876543210')),/private details/);
});
test('review-only attachment, idempotent retry and private staff-only access',async()=>{
  const file=await snapshot('HANDPUMP');
  await attach(randomUUID(),file,409);
  const session=await draft(), request=randomUUID();
  assert.deepEqual(await attach(session,file,200,request),{photo:true});
  assert.deepEqual(await attach(session,file,200,request),{photo:true});
  await attach(session,Buffer.from('not a photo'),422);
  const result=await chat(session,'','submit');
  assert.match(result.text,/Photo attached/);
  const complaint=result.ticket.id;
  assert.equal((await complaintUpdate(complaint)).hasPhoto,undefined);
  const read={action:'report-photo',complaint};
  await api('staff',read,401);
  await api('staff',read,404,'city-power');
  const officer=await api('staff',read,200,'city-water');
  assert.equal((await api('staff',read,200,'head')).photo,officer.photo);
  const meta=await sharp(Buffer.from(officer.photo,'base64')).metadata();
  assert.equal(meta.format,'jpeg');
  assert.equal(meta.exif,undefined);
  assert.ok((await api('staff',{action:'load'},200,'city-water')).cases.find(c=>c.id===complaint).hasPhoto);
  assert.equal((await store.query('SELECT * FROM pramaan_draft_photos')).rows.length,0);
});
test('removal, cancellation, expiry and restricted cases protect resident photos',async()=>{
  const file=await snapshot('PUBLIC TAP');
  const session=await draft();
  await attach(session,file);
  await attach(session,null);
  assert.doesNotMatch((await chat(session,'yes')).text,/Photo attached/);
  const other=await draft();
  await attach(other,file);
  await chat(other,'','cancel');
  assert.equal((await store.query('SELECT * FROM pramaan_draft_photos')).rows.length,0);
  const expired=await draft();
  await attach(expired,file);
  await store.query('UPDATE pramaan_draft_photos SET expires=0');
  assert.match((await chat(expired,'yes')).text,/expired/);
  const restricted=await draft('The handpump is broken and a bribe was requested');
  await attach(restricted,file);
  const {ticket}=await chat(restricted,'yes');
  const read={action:'report-photo',complaint:ticket.id};
  await api('staff',read,404,'city-water');
  await api('staff',read,200,'head');
});
test('Telegram photo is scanned at review, never treated as confirmation, and saved once',async t=>{
  const chat={id:701,type:'private'};
  const message=(update_id,fields)=>telegramResponse({update_id,message:{chat,...fields}});
  await message(1,{text:'No electricity since yesterday'});
  const site=await message(2,{text:'Govind Nagar'});
  assert.match(site.text,/landmark|nearby|street|lane/i);
  const impact=await message(20,{text:'Beside the park gate'});
  assert.doesNotMatch(impact.text,/send one photo/);
  const review=await message(21,{text:'All flats in our building are affected'});
  assert.match(review.text,/send one photo/);
  const bytes=await snapshot('POWER LINE');
  t.mock.method(globalThis,'fetch',async url=>String(url).endsWith('getFile')?
    Response.json({ok:true,result:{file_path:'photos/test.jpg'}}):new Response(bytes));
  const photo=[{file_id:'abc',file_size:bytes.length}];
  const received=await message(3,{photo});
  assert.match(received.text,/Scanned photo attached/);
  assert.deepEqual(await message(3,{photo}),received);
  assert.doesNotMatch(received.text,/PRM-/);
  const filed=await message(4,{text:'/submit'});
  assert.match(filed.text,/Photo attached/);
  await api('staff',{action:'report-photo',complaint:filed.text.match(/PRM-[A-F0-9]{16}/)[0]},200,'head');
});
