import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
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

test('an officer can post a visit, inspect the uploaded image and simulate all resident outcomes',async()=>{
  const image=await sharp({create:{width:228,height:159,channels:3,background:'#167eab'}}).png().toBuffer();
  const photo=image.toString('base64');
  for (const outcome of ['fixed','disputed','unanswered']) {
    const session=randomUUID();
    async function act(key,body={action:'load'}) {
      const res=await call(key,session,body);
      assert.equal(res.status,200);
      return res.json();
    }
    const officer='DEMO-03';
    const start=(await act(officer)).cases.find(c=>c.status==='Queued for review');
    const complaint=start.id,head=start.switchKey;
    assert.equal(head,'DEMO-01');
    const get=data=>data.cases.find(c=>c.id===complaint);
    async function approve(proposed) {
      const complete=proposed==='Awaiting confirmation';
      await act(officer,{action:'request',complaint,kind:'status',proposed,reason:'Fictional inspection update',...(complete?{photo}:{})});
      const loaded=await act(head);
      assert.equal(get(loaded).switchKey,officer);
      const {id}=loaded.requests.find(r=>r.complaint===complaint && r.proposed===proposed && r.state==='approved' && !r.reviewer);
      if(complete) {
        const evidence=await act(head,{action:'evidence',id});
        const meta=await sharp(Buffer.from(evidence.photo,'base64')).metadata();
        assert.deepEqual([meta.width,meta.height],[228,159]);
        assert.equal((await call('DEMO-05',session,{action:'evidence',id})).status,404);
      }
      return get(loaded);
    }
    assert.equal((await approve('Site visited')).status,'Site visited');
    const noPhoto={action:'request',complaint,kind:'status',proposed:'Awaiting confirmation',reason:'Missing evidence'};
    assert.equal((await call(officer,session,noPhoto)).status,400);
    let item=await approve('Awaiting confirmation');
    assert.equal(item.status,'Awaiting confirmation');
    assert.equal(item.simulation.count,1);
    const reply=async value=>{
      const {code,count}=item.simulation;
      item=get(await act(head,{action:'simulate',complaint,value,code,count}));
    };
    if(outcome==='fixed') {
      await reply('fixed');
      assert.equal(item.status,'Resolved');
    } else if(outcome==='disputed') {
      const revision=async()=>(await act(head,{action:'approval-alerts'})).disputeRevision;
      const before=await revision();
      await reply('no');
      const disputed=await revision();
      assert.notEqual(disputed,before);
      assert.equal(item.simulation.phase,'reason');
      await reply('absent');
      assert.notEqual(await revision(),disputed);
      assert.equal((await act(head)).disputeRevision,await revision());
      assert.equal(item.status,'Disputed');
      assert.equal(item.feedback,'No officer visited');
      assert.ok(item.alert);
    } else {
      for(let i=1;i<5;i++) await reply('remind');
      assert.equal(item.simulation.count,5);
      await reply('remind');
      assert.equal(item.status,'Not confirmed');
      assert.equal(item.attempts,5);
    }
    assert.equal(get(await act(officer)).status,item.status);
    assert.equal(item.simulation,undefined);
  }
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
  const alerts=async session=>(await (await call('DEMO-01',session,{action:'approval-alerts'})).json()).ids;
  assert.ok((await alerts(first)).includes(id));
  assert.ok(!(await alerts(second)).includes(id));
  const decision={action:'decide',complaint,id,state:'approved',decision:'Approved for sample visit'};
  assert.equal((await call('DEMO-03',first,decision)).status,403);
  assert.equal((await call('DEMO-01',first,decision)).status,200);
  assert.ok(!(await alerts(first)).includes(id));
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
