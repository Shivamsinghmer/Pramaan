import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomBytes, createHash, randomUUID } from 'node:crypto';
import sharp from 'sharp';

delete process.env.DATABASE_URL;
const dir = await mkdtemp(join(tmpdir(), 'pramaan-staff-'));
process.env.PRAMAAN_DATA_DIR = dir;
const keys = {};
const roster = ['head','city-water','city-power','priority-review'].map(desk => {
  keys[desk] = randomBytes(32).toString('hex');
  return { desk, id:desk+'-qa', hash:createHash('sha256').update(keys[desk]).digest('hex') };
});
process.env.PRAMAAN_STAFF = JSON.stringify(roster);
const { serveApi } = await import('../server/api.mjs');
const { store } = await import('../server/store.mjs');
const { registerComplaint, complaintUpdate, sendTurn } = await import('../server/complaints.mjs');
const { day, webInbox, runFollowups, telegramFeedback } = await import('../server/followups.mjs');
after(async () => { await store.close(); await rm(dir,{recursive:true,force:true}); });

async function dispatch(role, body) {
  const result = await serveApi(new Request('http://localhost/api/staff',{ method:'POST',
    headers:{ authorization:'Bearer '+keys[role] },body:JSON.stringify(body) }));
  return result;
}
async function visit(role, body={action:'load'}, status=200) {
  const result = await dispatch(role,body);
  const data = await result.json();
  assert.equal(result.status,status,typeof data === 'string'?data:'Unexpected response');
  return data;
}
const water = 'city-water', power = 'city-power';
test('staff access fails closed, rejects forged roles and keeps private fields off resident receipts', async () => {
  await visit('nobody',undefined,401);
  await visit(water,{action:'load',head:true},400);
  const item = await registerComplaint('The only handpump is dry. Someone asked for a bribe.', 'Govind Nagar');
  assert.equal(item.priority,undefined);
  assert.equal(item.sensitive,undefined);
  assert.equal((await visit(power)).cases.length,0);
  assert.match((await visit(water)).cases[0].description,/Restricted/);
  assert.match((await visit('head')).cases[0].description,/bribe/);
});
test('urgency and then age sort old and new cases, including Hindi sole-source outages',async()=>{
  await registerComplaint('Live wire on the street','Govind Nagar');
  await registerComplaint('Water supply deadline is today','Govind Nagar');
  await registerComplaint('हैंडपंप पानी का इकलौता स्रोत है और खराब है','Govind Nagar');
  for (const year of ['2023','2022']) {
    await store.query('INSERT INTO pramaan_complaints VALUES($1,$2)',[year,JSON.stringify({
      desk:'Urban drinking water',createdAt:year+'-01-01',description:'Only source of drinking water is dry.' })]);
  }
  await registerComplaint('Tap leaks','Govind Nagar');
  const {cases} = await visit('head');
  assert.deepEqual(cases.map(c=>c.priority),['emergency','urgent','urgent','urgent','urgent','time-sensitive','routine']);
  assert.deepEqual(cases.slice(1,3).map(c=>c.id),['2022','2023']);
});
test('transfer requires a district decision, rejection leaves ownership intact, approval moves once',async()=>{
  const {id:complaint} = await registerComplaint('Water supply has stopped at the tap','Govind Nagar');
  const input = {action:'request',kind:'transfer',destination:power,reason:'Repair the supply line',complaint};
  await visit(power,input,404);
  await visit('head',input,403);
  await visit(water,{...input,destination:water},400);
  const submitted = await visit(water,input);
  await visit(water,input,409);
  assert.equal((await complaintUpdate(complaint)).desk,'Urban drinking water');
  const decision = {action:'decide',complaint,id:submitted.requests[0].id,state:'rejected',decision:'Check the meter first.'};
  await visit(water,decision,403);
  await visit('head',decision);
  assert.equal((await complaintUpdate(complaint)).desk,'Urban drinking water');
  const retry = await visit(water,input);
  const approve = {...decision,id:retry.requests[0].id,state:'approved',decision:'Meter checked and confirmed.'};
  const race = await Promise.all([dispatch('head',approve),dispatch('head',approve)]);
  assert.deepEqual(race.map(r=>r.status).sort(),[200,409]);
  await visit('head',approve,409);
  assert.equal((await complaintUpdate(complaint)).desk,'Urban electricity');
  assert.equal((await visit(water)).cases.some(c=>c.id===complaint),false);
  assert.equal((await visit(water)).requests[0].state,'approved');
  assert.ok((await visit(power)).cases.some(c=>c.id===complaint));
  await visit(water,input,404);
});
test('funding and tasks require notes, prevent early closure and protect resident data',async()=>{
  const {id:complaint} = await registerComplaint('Tap is leaking','Govind Nagar');
  const input = {action:'request',kind:'funding',amount:4000,complaint,reason:'Replace broken pipe'};
  for (const amount of [-5,0,1.5,'500']) await visit(water,{...input,amount},400);
  const fund = (await visit(water,input)).requests[0];
  const task = (await visit(water,{action:'request',kind:'task',complaint,reason:'Arrange site inspection'})).requests[0];
  const move = (await visit(water,{action:'request',kind:'transfer',destination:power,complaint,reason:'Check supply line'})).requests[0];
  const alertIds=async()=>(await visit('head',{action:'approval-alerts'})).ids.filter(id=>[fund.id,task.id,move.id].includes(id)).sort();
  assert.deepEqual(await alertIds(),[fund.id,task.id,move.id].sort());
  await visit(water,{action:'approval-alerts'},403);
  const decide = { action:'decide',id:move.id,complaint,state:'approved',decision:'Proceed as requested' };
  await visit('head',decide,409);
  await visit(water,{action:'progress',complaint,status:'Resolved'},400);
  await visit('head',{...decide,id:fund.id,decision:' '},400);
  await visit('head',{...decide,id:fund.id});
  assert.deepEqual(await alertIds(),[task.id,move.id].sort());
  await visit('head',{...decide,id:task.id});
  await visit('head',{...decide,state:'rejected'});
  assert.deepEqual(await alertIds(),[]);
  const ticket = await complaintUpdate(complaint);
  assert.equal(ticket.status,'Queued for review');
  assert.doesNotMatch(JSON.stringify(ticket),/4000|Proceed|Replace broken/);
});
async function finishWebDraft(turn) {
  let reply=await turn('Govind Nagar');
  const answers={site:'Near the park gate',timing:'Three days',impact:'A few households are affected'};
  const asked=new Set();
  while (Object.hasOwn(answers,reply.question)) {
    assert.ok(!asked.has(reply.question));
    asked.add(reply.question);
    reply=await turn(answers[reply.question]);
  }
  assert.ok(reply.actions?.includes('submit'));
}
async function newWeb() {
  const session=randomUUID();
  const turn=(message,action)=>sendTurn('web:'+session,randomUUID(),message,action);
  await turn('','report');
  await turn('The only tap has been dry for weeks');
  await finishWebDraft(turn);
  const {ticket}=await turn('','submit');
  assert.equal(Date.parse(ticket.dueAt)-Date.parse(ticket.createdAt),5*day);
  return {session,complaint:ticket.id,due:Date.parse(ticket.dueAt)};
}

async function requestStatus(complaint,proposed,photo) {
  const input={action:'request',complaint,kind:'status',reason:'Test site inspection completed',proposed,photo};
  const result=await visit(water,input);
  const request=result.requests.find(r=>r.complaint===complaint && r.proposed===proposed && r.state==='approved' && !r.reviewer);
  assert.equal((await complaintUpdate(complaint)).status,proposed);
  return request.id;
}
const approveStatus=(complaint,id)=>visit('head',{action:'decide',id,complaint,state:'approved',decision:'Reviewed the site report'});
test('a visit photo is visible in history and completion requires its own evidence',async()=>{
  const {complaint}=await newWeb();
  const photo=(await sharp({create:{width:18,height:12,channels:3,background:'blue'}}).png().toBuffer()).toString('base64');
  const posted=await visit(water,{action:'request',complaint,kind:'status',proposed:'Site visited',reason:'Initial site inspection',photo});
  const visitNote=posted.requests.find(r=>r.complaint===complaint);
  assert.equal(visitNote.hasEvidence,true);
  assert.ok((await visit(water,{action:'evidence',id:visitNote.id})).photo);
  await visit(water,{action:'request',complaint,kind:'status',proposed:'Awaiting confirmation',reason:'Repair completed'},400);
  assert.equal((await complaintUpdate(complaint)).status,'Site visited');
});
async function complete(complaint) {
  await requestStatus(complaint,'In progress');
  const input={action:'request',complaint,kind:'status',reason:'New tap fitted',proposed:'Awaiting confirmation'};
  await visit(water,input,400);
  await visit(water,{...input,photo:'this-is-not-a-real-photo'},400);
  const image=await sharp({create:{width:16,height:16,channels:3,background:'green'}}).png().toBuffer();
  const id=await requestStatus(complaint,'Awaiting confirmation',image.toString('base64'));
  const photo=await visit('head',{action:'evidence',id});
  assert.equal((await sharp(Buffer.from(photo.photo,'base64')).metadata()).format,'jpeg');
  await visit(power,{action:'evidence',id},404);
  await visit('head',{action:'decide',id,complaint,state:'approved',decision:'Already posted by officer'},409);
  const ticket=await complaintUpdate(complaint);
  assert.equal(ticket.status,'Awaiting confirmation');
  assert.equal(ticket.photo,undefined);
  assert.equal(ticket.owner,undefined);
}
test('only the originating web resident can confirm after officer evidence',async()=>{
  const {session,complaint}=await newWeb();
  await complete(complaint);
  const [q]=(await webInbox([session])).questions;
  assert.equal(q.phase,'verify');
  assert.equal((await webInbox([randomUUID()],q.code,'fixed')).accepted,false);
  assert.equal((await webInbox([session],q.code,'fixed')).accepted,true);
  assert.equal((await webInbox([session],q.code,'fixed')).accepted,false);
  assert.equal((await complaintUpdate(complaint)).status,'Resolved');
});
test('negative confirmation asks why, escalates the site issue and cannot be replayed',async()=>{
  const {session,complaint}=await newWeb();
  await complete(complaint);
  const [q]=(await webInbox([session])).questions;
  const revision=async()=>(await visit('head',{action:'approval-alerts'})).disputeRevision;
  const before=await revision();
  const [reason]=(await webInbox([session],q.code,'no')).questions;
  const disputed=await revision();
  assert.notEqual(disputed,before);
  assert.equal(reason.phase,'reason');
  assert.equal((await webInbox([session],q.code,'fixed')).accepted,false);
  assert.equal((await webInbox([session],reason.code,'detail',Date.now(),'My phone is 9876543210')).accepted,false);
  await webInbox([session],reason.code,'detail',Date.now(),'The tap is still dry after the visit.');
  const dashboard=await visit('head');
  assert.notEqual(dashboard.disputeRevision,disputed);
  assert.equal(await revision(),dashboard.disputeRevision);
  const item=dashboard.cases.find(c=>c.id===complaint);
  assert.equal(item.status,'Disputed');
  assert.equal(item.feedback,'The tap is still dry after the visit.');
  assert.match(item.alert,/still dry/);
});
test('overdue work prompts the resident and unanswered notifications stop at five',async()=>{
  const {session,complaint,due}=await newWeb();
  assert.equal((await webInbox([session],null,null,due-1)).questions.length,0);
  for(let i=0;i<5;i++) {
    const now=due+day*i;
    const [q]=(await webInbox([session],null,null,now)).questions;
    assert.equal(q.phase,'progress');
    assert.equal(q.count,i+1);
    assert.equal((await webInbox([session],null,null,now+10)).questions[0].count,i+1);
  }
  assert.notEqual((await complaintUpdate(complaint)).status,'Not confirmed');
  assert.equal((await webInbox([session],null,null,due+day*5)).questions.length,0);
  assert.equal((await complaintUpdate(complaint)).status,'Not confirmed');
});
test('Telegram follow-ups retry failures, enforce private binding and stop after five sends',async()=>{
  const session='telegram:10203';
  const turn=text=>sendTurn(session,randomUUID(),text);
  for (const text of ['English','/report','Tap does not work','Govind Nagar','Near the park gate','Three days','A few households','Submit complaint']) await turn(text);
  const {rows:[row]}=await store.query("SELECT data FROM pramaan_complaints WHERE data->>'contact'=$1",[session]);
  const due=Date.parse(row.data.dueAt);
  const run=(send,now)=>runFollowups(send,now,10,row.data.id);
  assert.equal((await run(()=>{throw new Error('offline');},due)).failed,1);
  const prompts=[];
  const deliver=(target,prompt)=>{assert.equal(target,session);prompts.push(prompt);};
  for(let i=0;i<7;i++) {
    await run(deliver,due+i*day);
    await run(deliver,due+i*day);
  }
  assert.equal(prompts.length,5);
  assert.equal((await complaintUpdate(row.data.id)).status,'Not confirmed');
  assert.match((await telegramFeedback(session,prompts[0].choices[0])).text,/no longer active/);
  assert.equal((await serveApi(new Request('http://localhost/api/followups'))).status,401);
});
test('Telegram completion rejects another chat and accepts the intended resident exactly once',async()=>{
  const session='telegram:40201';
  for(const text of ['English','/report','The drinking water tap is broken','Govind Nagar','Near the park gate','Three days','A few households','Submit complaint'])
    await sendTurn(session,randomUUID(),text);
  const {rows:[row]}=await store.query("SELECT data FROM pramaan_complaints WHERE data->>'contact'=$1",[session]);
  const complaint=row.data.id;
  await complete(complaint);
  let question;
  await runFollowups((target,prompt)=>{assert.equal(target,session);question=prompt;},Date.now(),1,complaint);
  assert.match(question.text,/issue fixed/);
  assert.match((await telegramFeedback('telegram:40202',question.choices[0])).text,/no longer active/);
  assert.equal((await complaintUpdate(complaint)).status,'Awaiting confirmation');
  assert.match((await telegramFeedback(session,question.choices[0])).text,/recorded/);
  assert.equal((await complaintUpdate(complaint)).status,'Resolved');
  assert.match((await telegramFeedback(session,question.choices[1])).text,/no longer active/);
});
test('workload balancing uses department, active officers, weights and stable ownership',async()=>{
  const {distribute,priorityOf,orderCases}=await import('../server/assignment.mjs');
  const roster=['a','b','c','d'].map((id,i)=>({id,hash:id,desk:i===2?power:water,active:i!==3}));
  const data={desk:'Urban drinking water',status:'In progress',priority:'routine'};
  const rows=[{id:'critical',data:{...data,priority:'emergency'},officer:'a'},
    {id:'routine',data,officer:'b'}, {id:'new',data}, {id:'moved',data:{...data,desk:'Urban electricity'},officer:'a'}];
  const result=distribute(rows,roster);
  assert.deepEqual(Object.fromEntries(result.changes),{new:'b',moved:'c'});
  assert.deepEqual(result.officers.map(o=>o.load),[4,2,1]);
  assert.equal(priorityOf({...data,dueAt:new Date(0).toISOString()},day),'time-sensitive');
  assert.equal(priorityOf({...data,dueAt:new Date(0).toISOString()},day*2),'urgent');
  assert.equal(orderCases([{...data,id:'waiting',status:'Awaiting confirmation',priority:'emergency'},{...data,id:'next'}])[0].id,'next');
});
test('repeated lookups cannot promote a case, only an authorized request and head decision can',async()=>{
  const {requestPriority}=await import('../server/complaints.mjs');
  const session=randomUUID();
  const turn=(msg,action)=>sendTurn('web:'+session,randomUUID(),msg,action);
  await turn('','report');await turn('Tap leaks slowly');await finishWebDraft(turn);
  const {ticket}=await turn('','submit');
  for(let i=0;i<5;i++) assert.equal((await complaintUpdate(ticket.id)).urgency,'routine');
  const reason='Whole locality is now without drinking water';
  assert.match((await requestPriority(ticket.id,reason,['web:'+randomUUID()])).text,/original/);
  assert.match((await requestPriority(ticket.id,reason,['web:'+session])).text,/Sent/);
  assert.match((await requestPriority(ticket.id,reason,['web:'+session])).text,/already pending/);
  assert.equal((await complaintUpdate(ticket.id)).urgency,'routine');
  const r=(await visit('head')).requests.find(r=>r.complaint===ticket.id);
  assert.equal(r.proposed,'urgent');
  await approveStatus(ticket.id,r.id);
  assert.equal((await complaintUpdate(ticket.id)).urgency,'urgent');
  assert.equal((await complaintUpdate(ticket.id)).review,'approved');
});
test('Hindi handpump flow collects a landmark once, preserves corrections and honours refusal',async()=>{
  const session='telegram:79990';
  const turn=text=>sendTurn(session,randomUUID(),text);
  const statement='दबौली में हमारा इकलौता हैंडपंप एक हफ्ते से खराब है। हमें पानी लेने एक किलोमीटर जाना पड़ रहा है।';
  assert.match((await turn(statement)).text,/निशान/);
  assert.match((await turn(statement)).text,/निशान/);
  assert.match((await turn('पता नहीं')).text,/शिकायत दर्ज करें/);
  assert.match((await turn('अभी शिकायत दर्ज मत कीजिए।')).text,/रद्द/);
  assert.doesNotMatch((await turn('शिकायत दर्ज करें')).text,/PRM-[A-F0-9]{16}/);
  assert.match((await turn('मुझे पहले से दर्ज शिकायत का अपडेट चाहिए')).text,/नंबर/);
  assert.match((await turn('01234567')).text,/Track complaint/);
});

test('translation uses only authorized descriptions, supports both languages and blocks private content',async t=>{
  const description='हमनी के गली में दू दिन से नल में पानी नइखे आवत।';
  const {id:complaint}=await registerComplaint(description,'Govind Nagar');
  const row=(await visit(water)).cases.find(c=>c.id===complaint);
  assert.ok(row.canTranslate);
  const body={action:'translate',complaint,target:'en'};
  process.env.SARVAM_TRANSLATION_API_KEY='isolated-test';
  t.after(()=>delete process.env.SARVAM_TRANSLATION_API_KEY);
  let calls=0;
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    calls++;
    assert.equal(url,'https://api.sarvam.ai/v1/chat/completions');
    const req=JSON.parse(options.body);
    assert.equal(req.messages.at(-1).content,description);
    assert.ok(!options.body.includes('Govind Nagar')&&!options.body.includes(complaint));
    const content=req.messages[0].content.includes('standard Hindi')?'हमारी गली में दो दिन से पानी नहीं आ रहा है।':'The taps in our lane have been dry for two days.';
    return Response.json({choices:[{finish_reason:'stop',message:{content}}]});
  });
  await visit('nobody',body,401);
  await visit(power,body,404);
  await visit(water,{...body,target:'fr'},400);
  await visit(water,{...body,description:'arbitrary'},400);
  assert.equal(calls,0);
  assert.match((await visit(water,body)).translation,/two days/);
  assert.match((await visit('head',body)).translation,/two days/);
  assert.match((await visit('head',{...body,target:'hi'})).translation,/दो दिन/);
  assert.equal(calls,2);
  assert.equal((await visit(water)).cases.find(c=>c.id===complaint).description,description);
  for(const text of ['The water officer demanded a bribe','Call ९८७६५४३२१० about this tap','Please check the OTP 1234','Account number 123456']){
    await store.query("UPDATE pramaan_complaints SET data=jsonb_set(data,'{description}',to_jsonb($1::text)) WHERE id=$2",[text,complaint]);
    await visit(water,body,404);
    await visit('head',body,404);
  }
  assert.equal(calls,2);
});
test('provider faults and transliterations leave the original case accessible',async t=>{
  const {id:complaint}=await registerComplaint('The tap outside the library is leaking.','Govind Nagar');
  await visit(water);
  process.env.SARVAM_TRANSLATION_API_KEY='isolated-test';
  t.after(()=>delete process.env.SARVAM_TRANSLATION_API_KEY);
  let failed=true;
  t.mock.method(globalThis,'fetch',async()=>failed?new Response(null,{status:429}):Response.json({choices:[{finish_reason:'stop',message:{content:'Hamni ke gali mein pani nahi aa raha hai.'}}]}));
  const body={action:'translate',complaint,target:'en'};
  await visit(water,body,502);
  failed=false;
  await visit(water,body,502);
  assert.match((await visit(water)).cases.find(c=>c.id===complaint).description,/library/);
});

test('Bhojpuri web intake keeps its language through linked Telegram verification and preserves the reminder count',async()=>{
  const {issueTelegramReceipt,redeemTelegramReceipt}=await import('../server/telegram-receipts.mjs');
  const session=randomUUID(), owner='web:'+session, chat='telegram:890123';
  const turn=(message,action='')=>sendTurn(owner,randomUUID(),message,action,{language:'bho'});
  await turn('','report');
  await turn('हमनी के गली में सरकारी नल से पानी टपकत बा।');
  await turn('गोविंद नगर');
  await turn('नगर पार्क के मुख्य फाटक के लगे');
  const impact=await turn('तीन दिन से');
  assert.equal(impact.question,'impact');
  assert.match(impact.text,/कइसे करत बा/);
  const review=await turn('गली के पाँच घर के पानी भरे में दिक्कत बा');
  assert.ok(review.actions.includes('submit'));
  const saved=await turn('','submit');
  assert.match(saved.text,/रउआ शिकायत/);
  const id=saved.ticket.id;
  const payload=await issueTelegramReceipt(owner,id);
  const receipt=await redeemTelegramReceipt(chat,randomUUID(),payload.slice(8),false);
  assert.match(receipt.text,/रउआ शिकायत/);
  await complete(id);
  let prompt;
  await runFollowups(async(target,q)=>{assert.equal(target,chat);prompt=q;},Date.now(),1,id);
  assert.match(prompt.text,/रउआ दिक्कत/);
  const yes=prompt.choices.find(x=>x.startsWith('हाँ'));
  assert.match((await telegramFeedback(chat,yes)).text,/रउआ जवाब/);
  const item=(await visit('head')).cases.find(c=>c.id===id);
  assert.equal(item.status,'Resolved');
  assert.equal(item.attempts,1);
  assert.equal((await webInbox([session])).questions.length,0);
  assert.equal((await runFollowups(async()=>{},Date.now()+day,1,id)).sent,0);
});

test('cron cannot spend web reminders before a resident opens the inbox', async()=>{
  const {session,complaint,due}=await newWeb();
  for(let i=0;i<7;i++){
    assert.deepEqual(await runFollowups(()=>assert.fail('web-only'),due+i*day,1,complaint),
      {sent:0,failed:0,expired:0});
  }
  assert.equal((await webInbox([session],null,null,due+7*day)).questions[0].count,1);
});
test('silence after an explicit dispute cannot erase the objection',async()=>{
  const {session,complaint}=await newWeb();
  await complete(complaint);
  const [q]=(await webInbox([session])).questions;
  await webInbox([session],q.code,'no');
  for(let i=1;i<=6;i++) await webInbox([session],null,null,Date.now()+i*day);
  const item=(await visit('head')).cases.find(c=>c.id===complaint);
  assert.equal(item.status,'Disputed');
  assert.match(item.alert,/disputes/);
  assert.equal(item.attempts,5);
});
test('a previously posted progress update cannot override a newer report of no visit',async()=>{
  const {session,complaint,due}=await newWeb();
  const id=await requestStatus(complaint,'Site visited');
  const [q]=(await webInbox([session],null,null,due)).questions;
  await webInbox([session],q.code,'absent',due+1);
  const decision={action:'decide',id,complaint,state:'approved',decision:'Inspected the original request'};
  await visit('head',decision,409);
  assert.equal((await complaintUpdate(complaint)).status,'Disputed');
  await visit('head',{...decision,state:'rejected'},409);
});

test('an officer sees related reports and each resident verifies only their own repair',async()=>{
  const ids=[], owners=[];
  for (const [i,site] of ['Ward 17 library gate','Near the ward 17 library gate','Ward 19 library gate'].entries()) {
    const owner=randomUUID();
    const turn=(text,action)=>sendTurn('web:'+owner,randomUUID(),text,action);
    await turn('','report');
    await turn(i===0?'The handpump is dry':'The hand pump has stopped supplying drinking water');
    await turn('Govind Nagar');
    await turn(site);
    await turn('For a week');
    await turn('People buy water');
    const {ticket}=await turn('','submit');
    owners.push(owner); ids.push(ticket.id);
  }
  const cases=(await visit(water)).cases;
  assert.deepEqual(cases.find(c=>c.id===ids[0]).related.ids,[ids[1]]);
  assert.deepEqual(cases.find(c=>c.id===ids[1]).related.ids,[ids[0]]);
  assert.equal(cases.find(c=>c.id===ids[2]).related,undefined);
  assert.equal((await complaintUpdate(ids[0])).related,undefined);
  await complete(ids[0]);
  const [q]=(await webInbox([owners[0]])).questions;
  assert.equal((await webInbox([owners[1]],q.code,'fixed')).accepted,false);
  await webInbox([owners[0]],q.code,'fixed');
  assert.equal((await complaintUpdate(ids[0])).status,'Resolved');
  assert.notEqual((await complaintUpdate(ids[1])).status,'Resolved');
  assert.equal((await visit(water)).cases.find(c=>c.id===ids[1]).related,undefined);
});

test('a written Telegram dispute is bound to the specific resident and question',async()=>{
  const session='telegram:40251';
  for(const text of ['English','/report','The drinking water tap is broken','Govind Nagar','Near the park gate','Three days','A few households','Submit complaint'])
    await sendTurn(session,randomUUID(),text);
  const {rows:[row]}=await store.query("SELECT id FROM pramaan_complaints WHERE data->>'contact'=$1",[session]);
  await complete(row.id);
  let prompt;
  await runFollowups((_,p)=>{prompt=p;},Date.now(),1,row.id);
  const reason=await telegramFeedback(session,prompt.choices[1]);
  const detail='The officer visited, but the replacement pipe leaks.';
  assert.equal(await telegramFeedback(session,detail),null);
  assert.match((await telegramFeedback('telegram:40252',detail,reason.text)).text,/no longer active/);
  assert.match((await telegramFeedback(session,detail,reason.text)).text,/recorded/);
  assert.match((await telegramFeedback(session,detail,reason.text)).text,/no longer active/);
  const item=(await visit('head')).cases.find(c=>c.id===row.id);
  assert.equal(item.status,'Disputed');
  assert.ok(item.alert.includes(detail));
});
