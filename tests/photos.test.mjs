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
process.env.VERCEL_PROJECT_PRODUCTION_URL='pramaan.invalid';
process.env.PRAMAAN_CALLBACK_KEY=randomBytes(32).toString('hex');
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
test('attachment requires a draft or explicit start, idempotent retry and private staff-only access',async()=>{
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
test('web photo from first turn survives language selection, replacement, review and filing',async()=>{
  const session=randomUUID();
  const first=await snapshot('HANDPUMP');
  const submit=body=>api('chat',{session,language:'bho',requestId:randomUUID(),...body});
  const begin=await api('chat/photo',{session,language:'bho',begin:true,requestId:randomUUID(),photo:first.toString('base64')});
  assert.equal(begin.photo,true);
  const prompt=await submit({action:'report'});
  assert.ok(prompt.photo);
  assert.match(prompt.text,/भइल बा/);
  const location=await submit({message:'हैंडपंप खराब है'});
  assert.match(location.text,/कहाँ भइल/);
  await attach(session,Buffer.from('bad input'),422);
  await attach(session,await snapshot('PUBLIC WATER'));
  let reply=await submit({message:'गोविंद नगर'});
  for(const message of ['स्कूल के पास','कल से','सभी घर प्रभावित हैं']){
    assert.equal(reply.photo,true);
    reply=await submit({message});
  }
  assert.ok(reply.actions.includes('submit'));
  assert.ok(reply.photo);
  const edit=await submit({message:'edit'});
  assert.ok(edit.choices.includes('असर'));
  assert.ok(edit.photo);
  const corrected=await submit({message:'आपको असर में पूरा लिखना है कि आवा गमन में दिक्कत हो रही है और बच्चों के खेलने में भी दुविधा का सामना करना पड़ रहा है'});
  assert.ok(corrected.photo && corrected.actions.includes('submit'));
  for (const detail of ['हैंडपंप खराब है','गोविंद नगर','स्कूल के पास','कल से','आवा गमन में दिक्कत']) assert.ok(corrected.text.includes(detail));
  assert.doesNotMatch(corrected.text,/सभी घर प्रभावित|लिखना है/);
  const {ticket,text}=await submit({action:'submit'});
  assert.match(text,/फ़ोटो संलग्न/);
  assert.ok((await api('staff',{action:'report-photo',complaint:ticket.id},200,'city-water')).photo);
  const reference=ticket.id,phone='9876543210';
  const callback={session,reference,phone,consent:true};
  await api('chat/callback',{...callback,phone:'123'},400);
  await api('chat/callback',{...callback,consent:false},400);
  await api('chat/callback',{...callback,session:randomUUID()},403);
  assert.deepEqual(await api('chat/callback',callback),{saved:true});
  const reveal={action:'callback',complaint:reference};
  await api('staff',reveal,404,'city-power');
  assert.equal((await api('staff',reveal,200,'city-water')).phone,'+91'+phone);
  assert.ok(!JSON.stringify(await api('staff',{action:'load'},200,'head')).includes(phone));
  assert.ok(!JSON.stringify((await store.query('SELECT data FROM pramaan_complaints WHERE id=$1',[reference])).rows).includes(phone));
  await api('chat/callback',{...callback,phone:null,consent:false});
  await api('staff',reveal,404,'head');
  await api('telegram/receipt-link',{session:randomUUID(),reference},403);
  const {url}=await api('telegram/receipt-link',{session,reference});
  const start='/start '+new URL(url).searchParams.get('start');
  const redeem=id=>telegramResponse({update_id:id,message:{chat:{type:'private',id:8822},text:start}});
  assert.ok((await redeem(30)).text.includes(reference));
  assert.ok(!(await redeem(31)).text.includes(reference));
});
test('all chat languages persist and tracking never accepts draft photos',async()=>{
  const {languages}=await import('../shared/chat-languages.mjs');
  const prompts=new Set();
  for(const [language] of languages){
    const session=randomUUID();
    const reply=await api('chat',{session,requestId:randomUUID(),language,action:'report'});
    prompts.add(reply.text);
    const followup=await chat(session,'The pipe leaks');
    assert.equal(followup.question,'location');
    if(language!=='en')assert.doesNotMatch(followup.text,/Where did/);
    await chat(session,'','track');
    await api('chat/photo',{session,requestId:randomUUID(),begin:true,photo:'YWJj'},409);
  }
  assert.equal(prompts.size,8);
  await api('chat',{session:randomUUID(),requestId:randomUUID(),language:'bogus',action:'report'},400);
});
test('Telegram callbacks accept the sender’s shared contact only once after a confirmed filing',async()=>{
  const id=9928;
  let seq=0;
  const turn=data=>telegramResponse({update_id:++seq,message:{chat:{type:'private',id},from:{id},...data}});
  for(const text of ['English','/report','The water tap is broken','Govind Nagar','skip','skip','skip'])await turn({text});
  const receipt=await turn({text:'/submit'});
  assert.ok(receipt.reply_markup.keyboard.flat().some(item=>item.request_contact));
  const complaint=receipt.text.match(/PRM-[A-F0-9]{16}/)[0];
  const contact={phone_number:'919876543210',user_id:id};
  const reveal={action:'callback',complaint};
  await turn({contact:{...contact,user_id:1}});
  await api('staff',reveal,404,'head');
  assert.match((await turn({contact})).text,/Callback number saved/);
  assert.equal((await api('staff',reveal,200,'head')).phone,'+919876543210');
  assert.match((await turn({contact})).text,/No active/);
  const callPreference=async()=>(await store.query('SELECT data FROM pramaan_complaints WHERE id=$1',[complaint])).rows[0].data.callback.automated;
  assert.ok(!await callPreference());
  assert.match((await turn({text:'/callupdates '+complaint})).text,/opted into/);
  assert.equal(await callPreference(),true);
  assert.match((await turn({text:'/stopcalls '+complaint})).text,/stopped/);
  assert.equal(await callPreference(),false);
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
