import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

delete process.env.DATABASE_URL;
const dir = await mkdtemp(join(tmpdir(),'pramaan-judge-'));
process.env.PRAMAAN_DATA_DIR=dir;
process.env.PRAMAAN_JUDGE_DEMO='1';
process.env.PRAMAAN_STAFF=JSON.stringify([{id:'private-staff-id',desk:'head',hash:'private-staff-hash'}]);
const {store}=await import('../server/store.mjs');
const {serveApi}=await import('../server/api.mjs');
after(async()=>{await store.close();await rm(dir,{recursive:true,force:true});});
const url='https://example.test/api/staff';
const first=randomUUID(),second=randomUUID();
const call=(key,session=first,body={action:'load'},workspace='demo')=>serveApi(new Request(url,{
  method:'POST',headers:{'content-type':'application/json','x-pramaan-workspace':workspace,
    'x-pramaan-demo-session':session,authorization:'Bearer '+key},body:JSON.stringify(body)
}));
const directory=async()=> (await serveApi(new Request(url+'/demo-keys'))).json();

test('public sample credentials cannot access real cases or impersonate real staff',async()=>{
  const entries=await directory();
  assert.equal(entries.length,15);
  assert.doesNotMatch(JSON.stringify(entries),/private-staff/);
  for(const {key} of entries) assert.equal((await call(key,first,{action:'load'},'live')).status,401);
  assert.equal((await call('DEMO-16')).status,401);
  assert.equal((await call('DEMO-01','invalid')).status,400);
  await store.query("INSERT INTO pramaan_complaints VALUES ('LIVE-1',$1)",[JSON.stringify({description:'private resident'})]);
  const head=await (await call('DEMO-01')).json();
  assert.equal(head.cases.length,70);
  assert.ok(head.user.head && head.user.demo);
  assert.doesNotMatch(JSON.stringify(head),/LIVE-1|private resident|private-staff/);
  for (const action of ['callback','report-photo','translate']) {
    const body={action,complaint:'LIVE-1',...(action==='translate'?{target:'en'}:{})};
    assert.equal((await call('DEMO-01',first,body)).status,404);
  }
  const evidence=head.requests.find(r=>r.proposed==='Awaiting confirmation');
  assert.ok((await (await call('DEMO-01',first,{action:'evidence',id:evidence.id})).json()).photo);
});

test('officer and head share only the same browser session and cannot change live rows',async()=>{
  const officer=await (await call('DEMO-03')).json();
  assert.equal(officer.cases.length,5);
  const complaint=officer.cases.find(c=>c.status==='Queued for review').id;
  const reason='Sample field visit in this tab';
  const created=await call('DEMO-03',first,{action:'request',kind:'task',complaint,reason});
  assert.equal(created.status,200);
  const pending=await (await call('DEMO-01')).json();
  const id=pending.requests.find(r=>r.reason===reason).id;
  const decision={action:'decide',complaint,id,state:'approved',decision:'Approved for sample visit'};
  assert.equal((await call('DEMO-03',first,decision)).status,403);
  assert.equal((await call('DEMO-01',first,decision)).status,200);
  assert.equal((await (await call('DEMO-03')).json()).requests.find(r=>r.id===id).state,'approved');
  assert.ok(!(await (await call('DEMO-01',second)).json()).requests.some(r=>r.id===id));
  assert.equal((await store.query('SELECT * FROM pramaan_requests')).rows.length,0);
  assert.equal((await store.query('SELECT * FROM pramaan_complaints')).rows.length,1);
  await store.query("UPDATE pramaan_judge_sessions SET expires=now()-interval '1 hour'");
  assert.ok(!(await (await call('DEMO-01')).json()).requests.some(r=>r.id===id));
  process.env.PRAMAAN_JUDGE_DEMO='0';
  assert.deepEqual(await directory(),[]);
  assert.equal((await call('DEMO-01')).status,401);
});
