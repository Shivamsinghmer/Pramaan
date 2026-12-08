import { desks } from './kanpur.mjs';
import { signals } from './triage.mjs';
import { day, estimate } from './followups.mjs';

export const ranks=['emergency','urgent','time-sensitive','routine'];
export function priorityOf(data,now=Date.now()) {
  const base=ranks.includes(data.priority)?data.priority:
    data.status==='Priority review'?'emergency':signals(data.description || '').priority;
  const overdue=now-Date.parse(estimate(data));
  const floor=overdue>=2*day || data.status==='Disputed' ? 1 : overdue>=0 ? 2 : 3;
  return ranks[Math.min(ranks.indexOf(base),floor)];
}

function compare(a,b) {
  return ranks.indexOf(a.priority)-ranks.indexOf(b.priority) ||
    (a.createdAt || '').localeCompare(b.createdAt || '') || a.id.localeCompare(b.id);
}
export function orderCases(cases) {
  return cases.sort((a,b)=>Number(a.status==='Awaiting confirmation')-Number(b.status==='Awaiting confirmation') || compare(a,b));
}

export function distribute(cases,roster,now=Date.now()) {
  const officers=roster.filter(p=>Object.hasOwn(desks,p.desk) && p.active!==false && p.id && p.hash &&
    roster.filter(other=>other.id===p.id || other.hash===p.hash).length===1)
    .map(p=>({id:p.id,desk:desks[p.desk],open:0,load:0,assigned:0}));
  const changes=[];
  const waiting=[];
  function count(person,item) {
    person.assigned++;
    if (item.status!=='Resolved') {
      person.open++;
      person.load+=item.status==='Awaiting confirmation'?0.5:4-ranks.indexOf(item.priority);
    }
  }
  for(const {id,data,officer} of cases) {
    const item={id,desk:data.desk,priority:priorityOf(data,now),createdAt:data.createdAt,status:data.status};
    const current=officers.find(o=>o.id===officer && o.desk===item.desk);
    if(current) count(current,item);
    else if(data.status!=='Resolved') waiting.push({...item,previous:officer});
  }
  for(const item of orderCases(waiting)) {
    const next=officers.filter(o=>o.desk===item.desk).sort((a,b)=>
      a.load-b.load || a.open-b.open || a.assigned-b.assigned || a.id.localeCompare(b.id))[0];
    if(next) count(next,item);
    if(next || item.previous) changes.push([item.id,next?.id || null]);
  }
  return {officers,changes};
}

// This lock serializes placement, including transfers and concurrent multi-channel filings.
// The assignment table is separate so a sweep never overwrites new evidence or feedback.
export async function allocate(tx, sampleRoster) {
  let roster = sampleRoster;
  if (!roster) {
    if (!process.env.PRAMAAN_STAFF) return [];
    try { roster=JSON.parse(process.env.PRAMAAN_STAFF); } catch { return []; }
    if (!Array.isArray(roster)) return [];
    await tx.query("SELECT pg_advisory_xact_lock(hashtext('pramaan:placement'))");
  }
  const {rows}=await tx.query(`SELECT c.id,c.data,a.officer FROM pramaan_complaints c
    LEFT JOIN pramaan_assignments a ON a.complaint=c.id`);
  const {officers,changes}=distribute(rows,roster);
  for(const [id,officer] of changes) {
    if (!officer) await tx.query('DELETE FROM pramaan_assignments WHERE complaint=$1',[id]);
    else await tx.query(`INSERT INTO pramaan_assignments(complaint,officer) VALUES ($1,$2)
      ON CONFLICT(complaint) DO UPDATE SET officer=excluded.officer,assigned=now()`,[id,officer]);
  }
  return officers;
}
