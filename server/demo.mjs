import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
import { createCaseTables } from './store.mjs';
import { day, estimate, schedule, advance, answer, save } from './followups.mjs';
import { categories, desks } from './kanpur.mjs';
import { examples } from './demo-cases.mjs';

const hour = day/24;
const iso = time => new Date(time).toISOString();
const funding = {
  'ration-supply':['Calibrate or replace the weighing scale',4500],
  'city-water':['Replace the leaking supply joint and restore paving',18500],
  'rural-water':['Replace the pump impeller and arrange a temporary tanker',32000],
  'city-power':['Replace the overloaded distribution box',46000],
  'rural-power':['Test the transformer and replace the damaged protection unit',38000],
  'city-roads':['Rebuild the sunken road base and relay the surface',52000],
  'rural-roads':['Restore the damaged approach with compacted gravel',43000],
  'pwd-roads':['Reinforce the shoulder and repair the road edge',86000],
  'child-development':['Seal roof joints and replace damaged floor mats',14200],
  'city-sanitation':['Hire a smaller collection vehicle for the narrow lane',9200],
  'rural-sanitation':['Arrange mechanical emptying and safe disposal',7500],
};

// Five different points in a complaint's life per officer. Dates are relative to first use.
export function fixtures(roster,now=Date.now()) {
  const head=roster.find(o=>o.desk==='head' && o.active!==false)?.id;
  const officers=roster.filter(o=>desks[o.desk] && o.active!==false);
  const rows=[], requests=[], offsets={};
  for (const [i,officer] of officers.entries()) {
    const {desk}=officer;
    const [type,pool]=examples[desk];
    const offset=offsets[desk] || 0;
    offsets[desk]=offset+5;
    const intake=desk==='district-intake', emergency=desk==='priority-review';
    for (let n=0;n<5;n++) {
      const entry=pool[offset+n];
      if (!entry) throw new Error('Missing unique demo scenarios for '+desk);
      const [location,,override,demoLanguage,description,,site]=entry;
      const category=override??type;
      const id='DEMO-'+officer.id.toUpperCase()+'-'+(n+1);
      const age=[2*hour,14*hour,30*hour,2*day,9*day][n]+i*60000;
      const start=now-age;
      const data={id,demo:true,demoLanguage,category:categories[category].label,location,locationText:location,description,
        ...(site && {details:{site}}),
        desk:desks[desk],priority:emergency?'emergency':['urgent','time-sensitive','routine','routine','urgent'][n],
        status:emergency?'Priority review':intake?'Needs review':'Queued for review',createdAt:iso(start),
        hindi:/[\u0900-\u097f]/.test(description)};
      data.dueAt=estimate(data);
      schedule(data,Date.parse(data.dueAt));
      rows.push({id,data,officer:officer.id});
      function request(kind,reason,fields={},state='pending',hours=1,decision='Approved after review of the field notes.') {
        const at=start+hours*hour;
        const row={id:randomUUID(),complaint:id,kind,source:data.desk,author:officer.id,reason,
          state,created:iso(at),...fields};
        if (state!=='pending') Object.assign(row,kind==='status' ? {decided:iso(at)} : {reviewer:head,decision,decided:iso(at+hour/2)});
        requests.push(row);
        if (kind==='status' && state==='approved') {
          data.status=row.proposed;
          data.updatedAt=row.decided;
        }
      }
      if (n===0) {
        if (emergency) data.alert='Immediate hazard reported. Human review needed.';
        else if (intake) request('transfer','The location needs a sanitation inspection and a check of the responsibility boundary.',{destination:desks['city-sanitation']});
        else if (i%3===0) {
          data.review='pending';
          request('priority','The problem now affects the whole lane and the temporary alternative is unavailable. Please reassess urgency.',{author:'Resident',proposed:'emergency'});
        }
        continue;
      }
      if (n===1) {
        if (intake) request('task','Check the road register with the village office and municipality before assigning ownership.');
        else if (emergency) request('transfer','The electricity team has isolated the supply. Refer the remaining repair to urban electricity.',{destination:desks['city-power']});
        else {
          const [reason,amount]=offset ? ['Replace the faulty valve and reconnect the last row of houses',11400] : funding[desk];
          request('funding',reason+'. Cost includes materials and labour.',{amount},i%3===0?'approved':i%3===1?'pending':'rejected',1,
            i%3===0?'Approved within the maintenance budget.':'Attach an itemised quote before requesting funds again.');
        }
        continue;
      }
      if (n===2) {
        if (intake) {
          request('transfer','The report may be for the village handpump.',{destination:desks['rural-water']},'rejected',1,'Confirm which Barauli the resident meant before transferring.');
          data.alert='Two possible villages. Confirm tehsil.';
        } else {
          request('status','The field team inspected the reported location.',{proposed:'Site visited'},'approved');
          if (i%2) request('task','Arrange a joint inspection with the maintenance supervisor and record the repair plan.',{},'pending',4);
          else request('status','The inspection is complete and the team has started work.',{proposed:'In progress'},'approved',5);
        }
        continue;
      }
      if (n===3) {
        if (offset) {
          request('transfer','The standpost is working. The obstruction is in the adjacent drain.',{destination:desks['city-sanitation']});
          continue;
        }
        if (desk==='city-roads') request('transfer','The ownership register lists this crossing as a municipal road.',
          {source:desks['district-intake'],author:officers.find(o=>o.desk==='district-intake').id,destination:data.desk},'approved',1,'Transfer to municipal roads for inspection.');
        request('status','The crew visited the site and began corrective work.',{proposed:'In progress'},'approved',4);
        if (i%3===0) {
          request('status','Work is complete. Demonstration evidence attached.',{proposed:'Awaiting confirmation'},'approved',24);
          schedule(data,now,'verify'); advance(data,now);
        } else if (i%3===1) {
          data.review='approved';data.priority='urgent';
          request('priority','The temporary fix failed and access is blocked again.',{author:'Resident',proposed:'urgent'},'approved',12,'Impact has increased. Move to the urgent queue.');
        } else {
          data.dueAt=iso(now-6*hour);
          schedule(data,now-6*hour);
          advance(data,now-6*hour);
        }
        continue;
      }
      request('status','Site inspected and repair work started.',{proposed:'In progress'},'approved');
      request('status','Field team reports the work complete. Sample evidence attached.',{proposed:'Awaiting confirmation'},'approved',30);
      const sent=start+31*hour;
      schedule(data,sent,'verify');
      advance(data,sent);
      switch(i%6) {
        case 0: answer(data,'fixed',sent+hour); break;
        case 1: answer(data,'no',sent+hour); answer(data,'failed',sent+2*hour); break;
        case 2: for(let d=1;d<=5;d++) advance(data,sent+d*day); break;
        case 3: answer(data,'no',sent+hour); answer(data,'absent',sent+2*hour); break;
        case 4: answer(data,'no',sent+hour); break;
        case 5: for(let d=1;d<4;d++) advance(data,sent+d*day); break;
      }
    }
  }
  return {rows,requests};
}

// Transaction-local search_path never falls back to public. Live staff actions, resident
// lookups, and the notification worker cannot select or mutate these demonstration rows.
export async function openDemo(tx) {
  await tx.query('SET LOCAL search_path TO pramaan_demo');
  const exists=async()=> (await tx.query("SELECT to_regclass('pramaan_demo.pramaan_complaints') IS NOT NULL AS ready")).rows[0].ready;
  if (await exists()) return;
  await tx.query("SELECT pg_advisory_xact_lock(hashtext('pramaan:demo-init'))");
  if (await exists()) return;
  await tx.query('CREATE SCHEMA IF NOT EXISTS pramaan_demo');
  await createCaseTables(tx);
  const {rows,requests}=fixtures(JSON.parse(process.env.PRAMAAN_STAFF));
  await populateDemo(tx,rows,requests);
}

export async function populateDemo(tx,rows,requests) {
  const batch=[JSON.stringify(rows)];
  await tx.query('INSERT INTO pramaan_complaints SELECT id,data FROM jsonb_to_recordset($1::jsonb) AS r(id text,data jsonb)',batch);
  await tx.query(`INSERT INTO pramaan_assignments(complaint,officer,assigned)
    SELECT id,officer,(data->>'createdAt')::timestamptz FROM jsonb_to_recordset($1::jsonb) AS r(id text,data jsonb,officer text)`,batch);
  await tx.query(`INSERT INTO pramaan_requests SELECT * FROM jsonb_populate_recordset(NULL::pramaan_requests,$1::jsonb)`,[JSON.stringify(requests)]);
  // Clearly fictional placeholder, never a claim of real-world completion.
  const sample = await sharp({text:{text:'DEMO ONLY\nSample completion attachment',align:'center',dpi:160}}).flatten({background:'#f1efff'}).extend({top:50,bottom:50,left:50,right:50,background:'#f1efff'}).jpeg().toBuffer();
  await tx.query("INSERT INTO pramaan_evidence SELECT id,$1::bytea FROM pramaan_requests WHERE proposed='Awaiting confirmation'",[sample]);
  return sample;
}

export async function simulateReply(tx,{complaint,code,count,value,detail}) {
  const {rows:[row]}=await tx.query('SELECT data FROM pramaan_complaints WHERE id=$1 FOR UPDATE',[complaint]);
  const data=row?.data;
  const invalid=()=>{throw Object.assign(new Error('Refresh the example before responding.'),{status:409});};
  if (!data?.demo || !data.follow || data.follow.code!==code || data.follow.count!==count) invalid();
  const now=Date.now();
  if (value==='remind') advance(data,now);
  else if (!data.follow.shown || !answer(data,value,now,detail)) invalid();
  await save(tx,data);
}
