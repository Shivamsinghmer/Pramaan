import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomBytes, createHash } from 'node:crypto';
import { desks } from '../server/kanpur.mjs';

delete process.env.DATABASE_URL;
const dir=await mkdtemp(join(tmpdir(),'pramaan-demo-'));
process.env.PRAMAAN_DATA_DIR=dir;
const keys={};
const roster=['head',...Object.keys(desks),'city-water'].map((desk,i)=>{
  const id=desk+'-'+i;
  keys[id]=randomBytes(32).toString('hex');
  return {id,desk,hash:createHash('sha256').update(keys[id]).digest('hex')};
});
process.env.PRAMAAN_STAFF=JSON.stringify(roster);
const {staffAction}=await import('../server/staff.mjs');
const {store}=await import('../server/store.mjs');
const {runFollowups}=await import('../server/followups.mjs');
after(async()=>{await store.close();await rm(dir,{recursive:true,force:true});});
const head=roster[0].id;
const view=(id=head,body={action:'load'},demo=true)=>staffAction(new Headers({
  authorization:'Bearer '+keys[id],'x-pramaan-workspace':demo?'demo':'live'
}),body);

test('demo cases persist, stay out of live queues and use normal role boundaries',async()=>{
  const first=await view();
  assert.equal(first.cases.length,70);
  for(const code of ['hi','awa','bho','bra','bns','bjj','ur']){
    const cases=first.cases.filter(c=>c.demoLanguage===code);
    assert.equal(cases.length,10,code);
    for(const c of cases) assert.match(c.description,code==='ur'?/\p{Script=Arabic}/u:/\p{Script=Devanagari}/u);
  }
  assert.equal(new Set(first.cases.map(c=>c.description)).size,70);
  assert.ok(first.cases.every(c=>c.id.startsWith('DEMO-') && c.dueAt && !c.linked));
  assert.deepEqual(new Set(first.requests.map(r=>r.kind)),new Set(['funding','task','status','transfer','priority']));
  assert.ok(first.cases.some(c=>c.status==='Not confirmed' && c.attempts===5));
  assert.ok(first.cases.some(c=>c.status==='Resolved'));
  assert.ok(first.cases.some(c=>c.status==='Disputed'));
  for (const {id} of roster.slice(1)) {
    const officer=await view(id);
    assert.equal(officer.cases.length,5);
    assert.equal(new Set(officer.cases.map(c=>c.demoLanguage)).size,5);
    assert.ok(officer.cases.every(c=>c.officer===id && !c.simulation));
  }
  const pending=first.requests.find(r=>r.proposed==='Awaiting confirmation' && first.cases.some(c=>c.id===r.complaint && c.simulation?.phase==='verify' && c.simulation.count===1));
  const evidence={action:'evidence',id:pending.id};
  assert.ok((await view(head,evidence)).photo.length>50);
  await assert.rejects(view(head,evidence,false),{status:404});
  const decision={action:'decide',id:pending.id,complaint:pending.complaint,state:'approved',decision:'Verified the demo attachment.'};
  await assert.rejects(view(pending.author,decision),{status:403});
  const get=dashboard=>dashboard.cases.find(c=>c.id===pending.complaint);
  await assert.rejects(view(head,decision),{status:409});
  let item=get(first);
  assert.equal(item.status,'Awaiting confirmation');
  const reply=value=>({action:'simulate',complaint:item.id,code:item.simulation.code,count:item.simulation.count,value});
  await assert.rejects(view(head,reply('remind'),false),{status:403});
  await assert.rejects(view(pending.author,reply('remind')),{status:403});
  assert.equal(item.simulation.count,1);
  for(let i=1;i<5;i++) item=get(await view(head,reply('remind')));
  assert.equal(item.status,'Awaiting confirmation');
  assert.equal(item.simulation.count,5);
  item=get(await view(head,reply('remind')));
  assert.equal(item.status,'Not confirmed');
  assert.equal(item.attempts,5);
  assert.equal((await view()).requests.length,first.requests.length);
  assert.equal((await view(head,{action:'load'},false)).cases.length,0);
  assert.deepEqual(await runFollowups(()=>assert.fail('unexpected real delivery'),Date.now()+100*86400000),{sent:0,expired:0,failed:0});
});

test('existing English demo rows localize on read without changing case data or live reports',async()=>{
  const {examples,demoReport}=await import('../server/demo-cases.mjs');
  const [,description,,language,translated]=examples['city-water'][1][1];
  const old={description,demo:true,status:'In progress'};
  assert.deepEqual(demoReport(old),{description:translated,demoLanguage:language});
  assert.equal(old.description,description);
  assert.equal(demoReport({description}),undefined);
  assert.equal(demoReport({...old,description:'Custom sample report'}),undefined);
  const previous=(await view()).cases.find(c=>c.description===translated);
  await store.query("UPDATE pramaan_demo.pramaan_complaints SET data=jsonb_set(data,'{description}',to_jsonb($1::text)) WHERE id=$2",[description,previous.id]);
  const current=(await view()).cases.find(c=>c.id===previous.id);
  assert.equal(current.description,translated);
  assert.equal(current.demoLanguage,'ur');
  assert.equal(current.status,previous.status);
  assert.equal(current.officer,previous.officer);
});

test('all demo descriptions have built-in Hindi and English versions without provider calls',async t=>{
  t.mock.method(globalThis,'fetch',()=>assert.fail('offline demo must not use Sarvam'));
  const data=await view();
  for(const report of data.cases){
    assert.match(report.translations.hi,/\p{Script=Devanagari}/u);
    assert.match(report.translations.en,/[A-Za-z]/);
    assert.ok(!report.canTranslate);
  }
  const sample=data.cases.find(c=>c.demoLanguage==='ur');
  assert.deepEqual((await view(sample.officer)).cases.find(c=>c.id===sample.id).translations,sample.translations);
  await assert.rejects(view(head,{action:'translate',complaint:sample.id,target:'en'}),{status:404});
});

test('sample keys are local only and cannot authorize any live request',async()=>{
  const {serveApi}=await import('../server/api.mjs');
  const url='http://localhost/api/staff';
  const list=async localPreview=>(await serveApi(new Request(url+'/demo-keys'),{localPreview})).json();
  assert.deepEqual(await list(false),[]);
  const entries=await list(true);
  assert.equal(entries.length,roster.length);
  assert.deepEqual(Object.keys(entries[0]).sort(),['key','label']);
  const open=async(key,workspace,localPreview)=>serveApi(new Request(url,{method:'POST',
    headers:{authorization:'Bearer '+key,'x-pramaan-workspace':workspace,'content-type':'application/json'},
    body:JSON.stringify({action:'load'})}),{localPreview});
  for(const entry of entries) assert.equal((await open(entry.key,'live',true)).status,401);
  assert.equal((await open(entries[0].key,'demo',false)).status,401);
  const district=await (await open(entries[0].key,'demo',true)).json();
  assert.ok(district.user.head && district.user.demo);
  const officer=await (await open(entries[1].key,'demo',true)).json();
  assert.ok(!officer.user.head && officer.user.demo && officer.cases.every(c=>c.id.startsWith('DEMO-')));
});
