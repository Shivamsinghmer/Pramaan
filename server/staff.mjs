import {eligibleDescription,translateDescription} from './translation.mjs';
import { demoReport, demoTranslations } from './demo-cases.mjs';
import { judgeRoster, withJudgeSession } from './judge-demo.mjs';
import {openMobile} from './callback-contact.mjs';
import {optedIntoCalls,outboundSettings} from './phone-followups.mjs';
import { createHash, randomUUID } from 'node:crypto';
import { z } from 'zod';
import { openDemo, simulateReply } from './demo.mjs';
import { question } from './followups.mjs';
import { store } from './store.mjs';
import { desks } from './kanpur.mjs';
import { signals } from './triage.mjs';
import { relatedReports } from './related-reports.mjs';
import { disputeRevision } from './dispute-revision.mjs';
import { advance, estimate, schedule } from './followups.mjs';
import sharp from 'sharp';
import { allocate, orderCases, priorityOf, ranks } from './assignment.mjs';

const note = z.string().trim().min(5).max(600);
const complaint = z.string().min(1).max(64);
const fields = { action: z.literal('request'), complaint, reason: note };
const maxPhotoBytes = 2*1024*1024;
const evidencePhoto = z.string().min(20).max(4*Math.ceil(maxPhotoBytes/3));
const schema = z.union([
  z.strictObject({action:z.literal('simulate'), complaint, code:z.string().length(10), value:z.string().max(20), detail:note.optional(), count:z.number().int().min(0).max(5)}),
  z.strictObject({ action: z.literal('load') }),
  z.strictObject({ action: z.literal('approval-alerts') }),
  z.strictObject({action:z.literal('translate'),complaint,target:z.enum(['hi','en'])}),
  z.strictObject({ ...fields, kind: z.literal('transfer'), destination: z.enum(Object.keys(desks)) }),
  z.strictObject({ ...fields, kind: z.literal('funding'), amount: z.number().int().min(1).max(999999999) }),
  z.strictObject({ ...fields, kind: z.literal('task') }),
  z.strictObject({ action: z.literal('decide'), complaint, id: z.uuid(), state: z.enum(['approved','rejected']), decision: note }),
  z.strictObject({ ...fields,kind:z.literal('status'),proposed:z.enum(['Site visited','In progress']),photo:evidencePhoto.optional() }),
  z.strictObject({ ...fields,kind:z.literal('status'),proposed:z.literal('Awaiting confirmation'),photo:evidencePhoto }),
  z.strictObject({action:z.literal('evidence'), id:z.uuid()}),
  z.strictObject({action:z.literal('callback'), complaint}),
  z.strictObject({action:z.literal('report-photo'), complaint}),
]);

function reject(status, message) {
  throw Object.assign(new Error(message), { status });
}

// The public directory never derives identities or keys from staff credentials.
export function demoDirectory(localPreview = false) {
  if (process.env.PRAMAAN_JUDGE_DEMO === '1') return judgeRoster;
  if (!localPreview || process.env.VERCEL || process.env.DATABASE_URL?.trim() || !process.env.PRAMAAN_STAFF) return [];
  const roster = JSON.parse(process.env.PRAMAAN_STAFF).filter(p=>p.active!==false && (p.desk==='head'||Object.hasOwn(desks,p.desk)));
  const count = new Map();
  return roster.map(({desk,id},index)=>{
    const n = (count.get(desk)||0)+1;
    count.set(desk,n);
    const label = (desks[desk] || 'District head') + (roster.filter(p=>p.desk===desk).length>1 ? ' · '+n : '');
    return {label, id, desk, key:'DEMO-'+String(index+1).padStart(2,'0')};
  });
}

function authenticate(headers, localPreview) {
  const site = headers.get('sec-fetch-site');
  if (site && site !== 'same-origin') reject(403, 'Open the staff portal directly.');
  const alias = /^Bearer (DEMO-\d+)$/i.exec(headers.get('authorization'))?.[1];
  if (alias && headers.get('x-pramaan-workspace')==='demo') {
    const match = demoDirectory(localPreview).find(entry=>entry.key===alias.toUpperCase());
    if (match) return { id:match.id, desk:match.desk, head:match.desk==='head', sampleAccess:true, judge:process.env.PRAMAAN_JUDGE_DEMO === '1' };
  }
  if (!process.env.PRAMAAN_STAFF) reject(503, 'Staff access has not been configured.');
  const key = /^Bearer ([\w-]{32,100})$/.exec(headers.get('authorization'))?.[1];
  const digest = key && createHash('sha256').update(key).digest('hex');
  const roster = JSON.parse(process.env.PRAMAAN_STAFF);
  const matches = roster.filter(person => digest && person.hash === digest);
  const user = matches[0];
  if (matches.length !== 1 || !user.id || user.active===false || roster.filter(p => p.id === user.id).length !== 1 ||
      !(user.desk === 'head' || Object.hasOwn(desks, user.desk))) reject(401, 'Invalid staff access key.');
  return { id: user.id, desk: user.desk, head: user.desk === 'head' };
}

async function dashboard(tx, user) {
  const label = desks[user.desk] ?? null;
  const loads=await allocate(tx, user.judge ? judgeRoster : undefined);
  const samples=user.sampleAccess ? demoDirectory(true) : [];
  const { rows } = await tx.query(`SELECT c.id,c.data,a.officer FROM pramaan_complaints c
    LEFT JOIN pramaan_assignments a ON a.complaint=c.id
    WHERE $1::text IS NULL OR data->>'desk'=$1`, [label]);
  const visible=rows.filter(r=>user.head || r.officer===user.id);
  const visibleIds=new Set(visible.map(r=>r.id));
  const related=relatedReports(rows.filter(r=>!r.data.sensitive && !signals(r.data.description || '').sensitive));
  const cases = orderCases(visible.map(({ id, data, officer }) => {
    const { category, status, createdAt, desk, description, locationText, location, when } = data;
    const signal = signals(description || '');
    const restricted = (signal.sensitive || data.sensitive) && !user.head;
    const priority=priorityOf(data);
    const otherDesk=samples.find(entry=>user.head ? entry.id===officer : entry.desk==='head');
    const match=related.get(id);
    const phoneEnabled=!user.demo && optedIntoCalls(data) && Boolean(outboundSettings());
    return { id, category, status, createdAt, desk, priority, officer,
      ...(match?.group.length>1 && {related:{count:match.group.length-1,issue:match.issue,ids:match.group.filter(other=>other!==id && visibleIds.has(other))}}),
      ...(otherDesk ? {switchKey:otherDesk.key} : {}),
      ...(data.callback && !restricted && !user.demo ? {hasCallback:true} : {}),
      ...(data.hasPhoto && !restricted ? {hasPhoto:true} : {}),
      ...(user.demo && user.head && data.follow ? {simulation:question(data)} : {}),
      dueAt:estimate(data),alert:data.alert || (status==='Awaiting confirmation' && !user.demo && !data.contact && !data.owner && !phoneEnabled ? 'Resident verification needs a linked contact channel' : !officer && status!=='Resolved' ? 'No active officer at this desk' : null),feedback:data.feedback,feedbackAt:data.feedbackAt,
      attempts:data.follow?.count ?? data.attempts, linked:Boolean(data.contact || data.owner || phoneEnabled),
      ...(phoneEnabled && {phoneEnabled:true}),...(!restricted && data.lastPhoneOutcome && {lastPhoneOutcome:data.lastPhoneOutcome}),
      ...(!user.demo && data.contact ? {telegram:true,copyFailed:Boolean(data.copyFailed)} : {}),
      location: restricted ? location : locationText || location,
      description: restricted ? 'Restricted allegation. Contact the district head for review.' : description,
      ...(user.demo && !restricted ? {...demoReport(data),translations:demoTranslations(data)} : {}),
      ...(!user.demo && eligibleDescription(data) ? {canTranslate:true} : {}),
      impact: restricted ? undefined : data.details?.impact,
      site: restricted ? undefined : data.details?.site,
      when: restricted ? undefined : when };
  }));
  const { rows: requests } = await tx.query(`SELECT r.*,
    (($1::text IS NULL OR (c.data->>'desk'=$1 AND a.officer=$2)) AND
      EXISTS (SELECT 1 FROM pramaan_evidence e WHERE e.request_id=r.id)) AS "hasEvidence"
    FROM pramaan_requests r
    JOIN pramaan_complaints c ON c.id=r.complaint
    LEFT JOIN pramaan_assignments a ON a.complaint=c.id
    WHERE $1::text IS NULL OR (c.data->>'desk'=$1 AND a.officer=$2) OR r.author=$2
    ORDER BY r.created DESC, r.id`, [label, user.id]);
  return { user, desks, cases, requests, ...(user.head && {disputeRevision:disputeRevision(rows.filter(r=>r.data.status==='Disputed').map(r=>({...r.data,id:r.id})))}),
    loads:user.head ? loads : loads.filter(o=>o.id===user.id) };
}

async function change(tx, user, input) {
  const { complaint, action } = input;
  if (user.head !== (action === 'decide')) reject(403, 'This action belongs to another role.');
  // Serialize decisions, duplicate submissions and closure on the same complaint.
  const { rows: [row] } = await tx.query(`SELECT c.data,a.officer FROM pramaan_complaints c
    LEFT JOIN pramaan_assignments a ON a.complaint=c.id WHERE c.id=$1 FOR UPDATE OF c`, [complaint]);
  if (!row || (!user.head && (row.data.desk !== desks[user.desk] || row.officer!==user.id))) reject(404, 'Case unavailable at your desk.');
  const data = row.data;
  const verifying = data.status === 'Awaiting confirmation';
  const closed = data.status === 'Resolved';
  if ((closed || verifying) && action !== 'decide') reject(409,closed ? 'This case is already resolved.' : 'Waiting for the resident to verify the work.');
  const { rows: pending } = await tx.query("SELECT * FROM pramaan_requests WHERE complaint=$1 AND state='pending'", [complaint]);
  if (action === 'request') {
    const { kind, destination, reason, amount } = input;
    if (desks[destination] === data.desk) reject(400, 'Choose a different desk.');
    if (kind !== 'status' && pending.some(r => r.kind === kind)) reject(409, 'This request type is already awaiting review.');
    const id=randomUUID();
    if (kind==='status') {
      if (input.proposed==='Awaiting confirmation' && data.follow?.phase==='reason')
        reject(409,'The resident is describing the outstanding issue. Wait for their response before requesting confirmation again.');
      // A new field report supersedes any status proposal from the earlier approval workflow.
      await tx.query("UPDATE pramaan_requests SET state='rejected',decision='Superseded by a new officer update',decided=now() WHERE complaint=$1 AND kind='status' AND state='pending'",[complaint]);
    }
    await tx.query(`INSERT INTO pramaan_requests(id,complaint,kind,source,author,reason,destination,amount,proposed)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [id,complaint,kind,data.desk,user.id,reason,desks[destination] ?? null,amount ?? null,input.proposed ?? null]);
    if (input.photo) {
      let photo;
      try {
        const bytes=Buffer.from(input.photo,'base64');
        if (bytes.length>maxPhotoBytes) throw new Error();
        const image=sharp(bytes,{limitInputPixels:25000000});
        if (!['jpeg','webp','png'].includes((await image.metadata()).format)) throw new Error();
        photo=await image.rotate().resize({width:1440,height:1440,fit:'inside',withoutEnlargement:true}).jpeg({quality:82}).toBuffer();
      } catch { reject(400,'Choose a valid JPEG, PNG or WebP photo under 2 MB and 25 megapixels.'); }
      await tx.query('INSERT INTO pramaan_evidence VALUES ($1,$2)',[id,photo]);
    }
    if (kind!=='status') return;
    await tx.query("UPDATE pramaan_requests SET state='approved',decided=now() WHERE id=$1",[id]);
    delete data.statusReview;
    if (data.follow?.phase!=='reason') data.status=input.proposed;
    if (input.proposed==='Awaiting confirmation') {
      const now=Date.now();
      schedule(data,now,'verify');
      if (user.demo) advance(data,now);
    } else if (!data.follow) {
      schedule(data,Math.max(Date.now(),Date.parse(estimate(data)) || 0));
    }
  }
  if (action === 'decide') {
    const request = pending.find(r => r.id === input.id);
    if (!request) reject(409, 'Request is no longer pending. Refresh the queue.');
    if ((closed || verifying) && input.state==='approved' && ['transfer','priority','status'].includes(request.kind))
      reject(409,'This change cannot be applied during or after resident verification.');
    if (request.author === user.id) reject(403, 'You cannot review your own request.');
    if (request.kind==='status' && input.state==='approved' && data.feedbackAt) {
      const stale=data.statusReview?.id===request.id
        ? data.statusReview.feedbackAt!==data.feedbackAt
        : Date.parse(data.feedbackAt)>=new Date(request.created).getTime();
      if (stale) reject(409,'The resident replied after this request. Reject it and ask for an updated report.');
    }
    const moving = request.kind === 'transfer' && input.state === 'approved';
    if (moving && request.source !== data.desk) reject(409, 'The case has moved.');
    const completion=request.proposed==='Awaiting confirmation' && input.state==='approved';
    if (completion && !(await tx.query('SELECT 1 FROM pramaan_evidence WHERE request_id=$1',[request.id])).rows.length)
      reject(409,'Ask the assigned officer to submit a completion photo.');
    if ((moving || completion) && pending.length > 1) reject(409, 'Decide other pending requests first.');
    if (completion && !['Site visited','In progress'].includes(data.status)) reject(409,'Reject this update and review the latest resident report.');
    await tx.query(`UPDATE pramaan_requests SET state=$2, reviewer=$3, decision=$4, decided=now() WHERE id=$1`,
      [request.id,input.state,user.id,input.decision]);
    if (request.kind==='priority') {
      data.review=input.state;
      if(input.state==='approved') data.priority=ranks[Math.min(ranks.indexOf(priorityOf(data)),ranks.indexOf(request.proposed))];
    } else if (moving) {
      data.desk = request.destination;
      data.status = 'Queued for review';
    } else if (request.kind==='status' && input.state==='approved') {
      data.status=request.proposed;
      delete data.alert;
      if (completion) {
        const now=Date.now();
        schedule(data,now,'verify');
        // A demo has no delivery worker. Show the first simulated prompt now.
        if (user.demo) advance(data,now);
      }
      else if (!data.follow || data.follow.phase==='reason') schedule(data,Math.max(Date.now(),Date.parse(estimate(data)) || 0));
    } else return;
  }
  data.updatedAt = new Date().toISOString();
  await tx.query('UPDATE pramaan_complaints SET data=$2 WHERE id=$1', [complaint,JSON.stringify(data)]);
}

export async function staffAction(headers, body, localPreview = false) {
  const user = authenticate(headers, localPreview);
  const demo = headers.get('x-pramaan-workspace') === 'demo';
  if (demo) user.demo = true;
  const input = schema.safeParse(body);
  if (!input.success) reject(400, 'Check the request fields. Notes must contain 5 to 600 characters.');
  if (input.data.action==='approval-alerts' && !user.head) reject(403,'Approval alerts are for the district head.');
  if(input.data.action==='translate'){
    if(demo) reject(404,'Use the built-in demo translations.');
    const {complaint,target}=input.data;
    // Recheck access after the network call in case the case was transferred.
    // Do not hold a database connection or transaction while waiting for Sarvam.
    async function authorizedReport(){
      const {rows:[row]}=await store.query(`SELECT c.data FROM pramaan_complaints c
        LEFT JOIN pramaan_assignments a ON a.complaint=c.id
        WHERE c.id=$1 AND ($2::boolean OR (c.data->>'desk'=$3 AND a.officer=$4))`,
        [complaint,user.head,desks[user.desk]??null,user.id]);
      if(!row||!eligibleDescription(row.data)) reject(404,'Translation unavailable for this complaint.');
      return row.data;
    }
    const report=await authorizedReport();
    const translation=await translateDescription(report,target);
    if((await authorizedReport()).description!==report.description) reject(409,'The report changed. Refresh before translating.');
    return {target,translation};
  }
  const run = async tx => {
    if (demo && !user.judge) await openDemo(tx);
    if (input.data.action==='approval-alerts') {
      const {rows}=await tx.query("SELECT id FROM pramaan_requests WHERE state='pending' AND kind IN ('funding','transfer','task')");
      const {rows:disputes}=await tx.query(`SELECT id,data->>'alert' AS alert,data->>'feedback' AS feedback,data->>'feedbackAt' AS "feedbackAt"
        FROM pramaan_complaints WHERE data->>'status'='Disputed'`);
      return {ids:rows.map(row=>row.id),disputeRevision:disputeRevision(disputes)};
    }
    if (input.data.action==='simulate') {
      if (!demo || !user.head) reject(403,'Simulation is only available at the district demo desk.');
      await simulateReply(tx,input.data);
      return dashboard(tx,user);
    }
    if(input.data.action==='callback'){
      if(demo)reject(404,'Callback unavailable.');
      const {rows:[row]}=await tx.query(`SELECT c.data FROM pramaan_complaints c
        LEFT JOIN pramaan_assignments a ON a.complaint=c.id
        WHERE c.id=$1 AND ($2::boolean OR (c.data->>'desk'=$3 AND a.officer=$4))`,
        [input.data.complaint,user.head,desks[user.desk]??null,user.id]);
      if(!row?.data.callback||(!user.head&&(row.data.sensitive||signals(row.data.description||'').sensitive)))reject(404,'Callback unavailable.');
      return {phone:openMobile(row.data.callback.encrypted,input.data.complaint),source:row.data.callback.source};
    }
    if (input.data.action==='report-photo') {
      if (demo) reject(404,'Photo unavailable.');
      const {rows:[row]}=await tx.query(`SELECT p.photo,c.data FROM pramaan_report_photos p
        JOIN pramaan_complaints c ON c.id=p.complaint LEFT JOIN pramaan_assignments a ON a.complaint=c.id
        WHERE c.id=$1 AND ($2::boolean OR (c.data->>'desk'=$3 AND a.officer=$4))`,
        [input.data.complaint,user.head,desks[user.desk] ?? null,user.id]);
      if (!row || (!user.head && (row.data.sensitive || signals(row.data.description || '').sensitive))) reject(404,'Photo unavailable.');
      return {photo:Buffer.from(row.photo).toString('base64')};
    }
    if (input.data.action==='evidence') {
      const {rows:[e]}=await tx.query(`SELECT photo FROM pramaan_evidence e JOIN pramaan_requests r ON e.request_id=r.id
        JOIN pramaan_complaints c ON c.id=r.complaint LEFT JOIN pramaan_assignments a ON a.complaint=c.id
        WHERE r.id=$1 AND ($2::boolean OR (c.data->>'desk'=$3 AND a.officer=$4))`,
        [input.data.id,user.head,desks[user.desk] ?? null,user.id]);
      if (!e) reject(404,'Photo unavailable.');
      return {photo:Buffer.from(e.photo).toString('base64')};
    }
    if (input.data.action !== 'load') await change(tx,user,input.data);
    return dashboard(tx,user);
  };
  if (user.judge) {
    const session = z.uuid().safeParse(headers.get('x-pramaan-demo-session'));
    if (!demo || !session.success) reject(400,'Open the demo from the officer sign-in page.');
    return withJudgeSession(session.data, input.data.action, run);
  }
  return store.transaction(run);
}
