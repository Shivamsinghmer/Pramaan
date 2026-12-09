import assert from 'node:assert/strict';
import {after,test} from 'node:test';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';

delete process.env.DATABASE_URL;
const dir=await mkdtemp(join(tmpdir(),'pramaan-outbound-'));
Object.assign(process.env,{PRAMAAN_DATA_DIR:dir,PRAMAAN_TRACKING_PIN_KEY:randomUUID(),
  PRAMAAN_PHONE_FOLLOWUPS:'on',SARVAM_API_KEY:'test',SARVAM_ORG_ID:'test',SARVAM_WORKSPACE_ID:'test',
  SARVAM_FOLLOWUP_AGENT_ID:'followup-test',SARVAM_FOLLOWUP_AGENT_VERSION:'2',SARVAM_OUTBOUND_CONNECTION_ID:'test',
  SARVAM_INBOUND_NUMBER:'+911155550001',SARVAM_OUTBOUND_NUMBER:'+911155550001',SARVAM_FOLLOWUP_WEBHOOK_URL:'https://test.invalid/api/integrations/sarvam/followup-result'});
const {store}=await import('../server/store.mjs');
const {day,runFollowups,schedule}=await import('../server/followups.mjs');
const {receivePhoneResult}=await import('../server/phone-followups.mjs');
const {openMobile,sealMobile}=await import('../server/callback-contact.mjs');
const {sarvamComplaintResponse}=await import('../server/sarvam-complaints.mjs');
const {serveApi}=await import('../server/api.mjs');
const {telegramResponse}=await import('../server/telegram.mjs');
const {deliverPhoneReceipts}=await import('../server/phone-receipts.mjs');
after(async()=>{await store.close();await rm(dir,{recursive:true,force:true});});
const now=Date.now();
async function fixture(extra={}) {
  const id=randomUUID();
  const data={id,status:'Awaiting confirmation',language:'hi',hindi:true,callback:{
    encrypted:sealMobile('9876543210',id),source:'telegram',automated:true,consentedAt:new Date(now).toISOString()},...extra};
  schedule(data,now,'verify');
  await store.query('INSERT INTO pramaan_complaints VALUES ($1,$2)',[id,JSON.stringify(data)]);
  return id;
}
const read=async id=>(await store.query('SELECT data FROM pramaan_complaints WHERE id=$1',[id])).rows[0].data;
const tick=(id,at=now,send=()=>{throw Error('Unexpected Telegram send');})=>runFollowups(send,at,1,id);
function provider(t,status=200) {
  const calls=[];
  t.mock.method(globalThis,'fetch',async (url,init)=>{
    assert.equal(url,'https://apps.sarvam.ai/api/outbounds/v1/orgs/test/workspaces/test/outbounds');
    calls.push(JSON.parse(init.body));
    return Response.json({attempt_id:'test-'+calls.length},{status});
  });
  return calls;
}
const result=(payload,status,variables={},index=1)=>({app_id:'followup-test',app_version:2,status,
  attempt_id:'test-'+index,webhook_config:payload.webhook_config,final_agent_variables:variables});

test('verified caller claims the receipt and requests one Hindi dial without recurring consent',async t=>{
  const calls=provider(t);
  const filing=await sarvamComplaintResponse('file',{confirmed:true,interactionId:randomUUID(),description:'The public tap is broken.',
    locationText:'Govind Nagar',callerNumber:'+919876543210',inboundLine:process.env.SARVAM_INBOUND_NUMBER});
  const ref=filing.data.reference;
  const turn=(user,id,fields)=>telegramResponse({update_id:id,message:{chat:{id:user,type:'private'},from:{id:user},...fields}});
  const claim={text:'/start case_'+ref};
  assert.ok((await turn(334,1,claim)).reply_markup.keyboard.flat()[0].request_contact);
  assert.doesNotMatch((await turn(334,2,{contact:{user_id:334,phone_number:'+919876543211'}})).text,new RegExp(ref));
  await turn(333,3,claim);
  const receipt=await turn(333,4,{contact:{user_id:333,phone_number:'+919876543210'}});
  assert.match(receipt.text,new RegExp(ref));
  assert.equal(receipt.reply_markup.keyboard[0][0].text,'हिंदी कॉल लें · '+ref);
  assert.equal((await turn(333,41,{text:'/receipt '+ref})).reply_markup.keyboard[0][0].text,'हिंदी कॉल लें · '+ref);
  assert.match((await turn(334,42,{text:'/hindicall'})).text,/पहले/);
  assert.equal((await turn(334,5,{text:'/hindicall '+ref})).reply_markup.keyboard[0][0].text,'/receipt '+ref);
  await turn(333,6,{text:'/hindicall'});
  await turn(333,6,{text:'/hindicall'});
  await turn(333,7,{text:receipt.reply_markup.keyboard[0][0].text});
  assert.equal(calls.length,1);
  const data=await read(calls[0].webhook_config.metadata.complaint);
  assert.equal(data.follow.count,1);assert.equal(data.callback.automated,false);
  assert.equal(calls[0].app_config.agent_variables.preferred_language,'hi');
  const second=await sarvamComplaintResponse('file',{confirmed:true,interactionId:randomUUID(),description:'Drain blocked in the market.',
    locationText:'Govind Nagar',callerNumber:'+919876543210',inboundLine:process.env.SARVAM_INBOUND_NUMBER});
  const menu=await turn(333,8,{text:'/hindicall'});
  assert.ok(menu.reply_markup.keyboard.some(([button])=>button.text.endsWith(second.data.reference)));
  assert.equal(calls.length,1);
});

test('one verified Telegram opt-in sends future phone receipts once, survives filing retries and can be revoked',async()=>{
  const user=890,phone='+919876543289';
  const msg=(id,fields)=>telegramResponse({update_id:id,message:{chat:{id:user,type:'private'},from:{id:user},...fields}});
  const link=await msg(101,{text:'/connectphone'});
  assert.match(link.text,/future calls/);
  const typed=await msg(105,{text:phone});
  assert.equal(typed.reply_markup.keyboard[0][0].request_contact,true);
  assert.equal(typed.reply_markup.is_persistent,true);
  assert.ok(!typed.text.includes(phone));
  await msg(102,{contact:{user_id:user,phone_number:phone}});
  const file=async(interactionId,caller=phone)=>sarvamComplaintResponse('file',{confirmed:true,interactionId,
    description:'The public handpump is broken.',locationText:'Govind Nagar',callerNumber:caller,inboundLine:process.env.SARVAM_INBOUND_NUMBER});
  const deliveries=[];
  const send=async(to,prompt)=>deliveries.push({to,prompt});
  for(let i=0;i<2;i++) {
    const id=randomUUID(),{data}=await file(id);
    if (!i) await deliverPhoneReceipts(async()=>{throw Error('Telegram unavailable');},data.reference,now+100);
    await file(id);
    await Promise.all([deliverPhoneReceipts(send,data.reference,now+day),deliverPhoneReceipts(send,data.reference,now+day)]);
    assert.equal(deliveries.length,i+1);
    assert.equal(deliveries[i].to,'telegram:'+user);
    assert.match(deliveries[i].prompt.text,new RegExp(data.reference));
    assert.doesNotMatch(deliveries[i].prompt.text,new RegExp(data.pin));
  }
  const other=await file(randomUUID(),'+919876543288');
  await deliverPhoneReceipts(send,other.data.reference);
  await msg(103,{text:'/unlinkphone'});
  const after=await file(randomUUID());
  await deliverPhoneReceipts(send,after.data.reference);
  assert.equal(deliveries.length,2);
});

test('phone filings store caller ID privately even without automated-call opt-in; missing ID still files',async()=>{
  for (const [number,consent] of [['01155550002',false],['+919876543210',true],['anonymous',false]]) {
    const filing=await sarvamComplaintResponse('file',{confirmed:true,interactionId:randomUUID(),description:'Garbage collection stopped.',
      locationText:'Govind Nagar',callerNumber:number,inboundLine:process.env.SARVAM_INBOUND_NUMBER,automatedCallConsent:consent});
    assert.equal(filing.status,200);
    const {data}= (await store.query("SELECT data FROM pramaan_complaints WHERE data->>'voiceRef'=$1",[filing.data.reference])).rows[0];
    if (number==='anonymous') assert.equal(data.callback,undefined);
    else {
      assert.equal(openMobile(data.callback.encrypted,data.id),number.startsWith('0')?'+91'+number.slice(1):number);
      assert.equal(data.callback.automated,consent);
      assert.ok(!JSON.stringify(data).includes(number));
      assert.ok(!JSON.stringify(filing.data).includes(number));
    }
  }
});
test('Telegram and phone share five attempts; concurrent workers and webhook redelivery cannot double count',async t=>{
  const calls=provider(t),id=await fixture({contact:'telegram:123'}),messages=[];
  const send=async(session,prompt)=>messages.push(prompt);
  for(let slot=0;slot<5;slot++){
    const at=now+slot*day;
    const runs=await Promise.all([tick(id,at,send),tick(id,at,send)]);
    assert.equal(runs.reduce((sum,r)=>sum+r.sent,0),1);
    if (slot%2===1) {
      const body=result(calls.at(-1),slot===1?'busy':'no_answer',{},calls.length);
      assert.ok(await receivePhoneResult(body,at));
      assert.ok(await receivePhoneResult(body,at));
    }
    assert.equal((await read(id)).follow.count,slot+1);
  }
  assert.equal(calls.length,2);assert.equal(messages.length,3);
  assert.equal((await tick(id,now+5*day,send)).expired,1);
  assert.equal((await read(id)).status,'Not confirmed');
});
test('a call can confirm only its own complaint; a spoken dispute sends its detail to district review',async t=>{
  const calls=provider(t),a=await fixture(),b=await fixture();
  await tick(a);await tick(b);
  const body=result(calls[0],'connected',{resident_confirmed:true,followup_answer:'no',followup_detail:'The broken tap still leaks.'});
  const post=body=>serveApi(new Request(process.env.SARVAM_FOLLOWUP_WEBHOOK_URL,{method:'POST',body:JSON.stringify(body)}));
  assert.equal((await post({...body,webhook_config:{metadata:{...body.webhook_config.metadata,complaint:b}}})).status,403);
  assert.equal((await post(body)).status,200);
  assert.equal((await post(body)).status,200);
  assert.match((await read(a)).alert,/broken tap still leaks/);
  assert.equal((await read(b)).status,'Awaiting confirmation');
  assert.ok(await receivePhoneResult(result(calls[1],'connected',{resident_confirmed:true,followup_answer:'fixed'},2)));
  assert.equal((await read(b)).status,'Resolved');
  assert.equal((await read(a)).status,'Disputed');
});
test('only opted-in numbers can receive calls and explicit provider rejection preserves the slot',async t=>{
  const calls=provider(t,422);
  for (const extra of [{sensitive:true},{demo:true},{callback:{automated:false}},{callback:{source:'web',automated:true}}])
    assert.equal((await tick(await fixture(extra))).sent,0);
  assert.equal(calls.length,0);
  const id=await fixture({contact:'telegram:123'});
  await tick(id,now,()=>{});
  assert.equal((await tick(id,now+day)).failed,1);
  assert.equal((await read(id)).follow.count,1);
  assert.equal((await tick(id,now+day+60000,()=>{})).sent,1);
  assert.equal((await read(id)).follow.count,2);
  assert.equal(calls.length,1);
});
test('an ambiguous network timeout uses one slot and does not redial that day',async t=>{
  const mock=t.mock.method(globalThis,'fetch',async()=>{throw Error('timeout');});
  const id=await fixture();
  assert.equal((await tick(id)).failed,1);
  await tick(id);
  assert.equal(mock.mock.callCount(),1);
  assert.equal((await read(id)).follow.count,1);
});
