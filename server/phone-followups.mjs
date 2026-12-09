import {createHash, randomBytes, timingSafeEqual} from 'node:crypto';
import {openMobile} from './callback-contact.mjs';
import {advance,answer,day,question,save} from './followups.mjs';
import {store} from './store.mjs';

export function outboundSettings(env=process.env) {
  const {SARVAM_API_KEY:key,SARVAM_ORG_ID:org,SARVAM_WORKSPACE_ID:workspace,
    SARVAM_FOLLOWUP_AGENT_ID:agent,SARVAM_OUTBOUND_CONNECTION_ID:connection,
    SARVAM_FOLLOWUP_WEBHOOK_URL:webhook}=env;
  const version=Number(env.SARVAM_FOLLOWUP_AGENT_VERSION);
  const caller=/^\+[1-9]\d{7,14}$/.test(env.SARVAM_OUTBOUND_NUMBER || '') && env.SARVAM_OUTBOUND_NUMBER;
  if (env.PRAMAAN_PHONE_FOLLOWUPS!=='on' || !key || !agent || !caller || !connection ||
      ![org,workspace].every(v=>v && /^[\w-]+$/.test(v)) || !Number.isSafeInteger(version) || version<1) return null;
  try {if (new URL(webhook).protocol!=='https:') return null;} catch {return null;}
  return {key,agent,version,caller,connection,webhook,url:'https://apps.sarvam.ai/api/outbounds/v1/orgs/'+org+'/workspaces/'+workspace+'/outbounds'};
}

const digest=value=>createHash('sha256').update(value).digest();
function hasCallDestination(data) {
  return !data.demo && !data.sensitive && data.status!=='Resolved' && data.callback &&
    ['telegram','inbound'].includes(data.callback.source) && Boolean(data.callback.encrypted);
}
export function optedIntoCalls(data) {
  return hasCallDestination(data) && data.callback.automated===true;
}
export function preferPhone(data,settings) {
  if (!settings || !optedIntoCalls(data)) return false;
  if (!data.contact) return true;
  return data.follow.count%2===1 && data.follow.phone?.outcome!=='rejected';
}

// Commit the slot before making the network request. A timeout or worker crash
// can leave its outcome unknown, but another worker cannot redial the same slot.
export function reservePhone(data,settings) {
  const secret=randomBytes(32).toString('hex');
  data.follow.phone={hash:digest(secret).toString('hex'),count:data.follow.count,agent:settings.agent,
    version:settings.version,consentedAt:data.callback.consentedAt,outcome:'reserved'};
  return {id:data.id,secret};
}
// An explicit request in the linked private chat authorizes one dial only.
// Claim the shared slot before contacting Sarvam, including on webhook redelivery.
export async function requestHindiCall(session,reference,updateId,now=Date.now()) {
  const settings=outboundSettings();
  if (!settings) return false;
  const reservation=await store.transaction(async tx=>{
    const claimUpdate=await tx.query('INSERT INTO pramaan_replies VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING RETURNING id',
      [session,updateId,JSON.stringify({text:'कॉल अनुरोध प्राप्त हुआ।'}),now]);
    if (!claimUpdate.rows.length) return;
    const {rows:[row]}=await tx.query(`SELECT c.data FROM pramaan_complaints c JOIN pramaan_voice_receipts v ON v.complaint_id=c.id
      WHERE v.reference=$1 AND c.data->>'contact'=$2 FOR UPDATE OF c`,[reference,session]);
    const data=row?.data;
    if (!data?.follow || !hasCallDestination(data) || data.follow.count>=5 ||
        (data.follow.count>0 && data.follow.next>now) || data.lastRequestedCallAt>now-day) return;
    advance(data,now);
    const claim=reservePhone(data,settings);
    data.follow.phone.once=true;
    data.lastRequestedCallAt=now;
    await save(tx,data);
    return claim;
  });
  return !!reservation && await dialReserved(reservation,settings,now)==='sent';
}
async function locked(tx,id) {
  return (await tx.query('SELECT data FROM pramaan_complaints WHERE id=$1 FOR UPDATE',[id])).rows[0]?.data;
}
function matches(data,secret) {
  const phone=data?.follow?.phone;
  return phone && timingSafeEqual(digest(secret),Buffer.from(phone.hash,'hex'));
}
export async function dialReserved({id,secret},settings,now) {
  return store.transaction(async tx=>{
    const data=await locked(tx,id);
    if (!matches(data,secret) || data.follow.phone.outcome!=='reserved') return;
    const f=data.follow, phone=f.phone, q=question(phone.once?{...data,hindi:true,language:'hi'}:data);
    if (!hasCallDestination(data) || !(phone.once || data.callback.automated) || data.callback.consentedAt!==phone.consentedAt) {
      f.count--;delete f.phone;f.next=now;
      await save(tx,data);return;
    }
    const payload={app_config:{app_id:settings.agent,app_version:settings.version,
      connection_config:{connection_id:settings.connection,agent_phone_number:settings.caller},
      agent_variables:{preferred_language:phone.once?'hi':q.language,complaint_reference:q.reference,followup_phase:q.phase,followup_question:q.text,
        allowed_answers:q.choices.map(c=>c.value).join(',')}},
      user_config:{user_phone_number:openMobile(data.callback.encrypted,id)},
      webhook_config:{url:settings.webhook,metadata:{complaint:id,receipt:secret}}};
    let response;
    try {
      response=await fetch(settings.url,{method:'POST',redirect:'error',headers:{'X-API-Key':settings.key,'Content-Type':'application/json'},
        body:JSON.stringify(payload),signal:AbortSignal.timeout(7000)});
      if (response.ok) {
        const {attempt_id}=await response.json();
        if (typeof attempt_id==='string' && attempt_id.length>0) {
          phone.attemptId=attempt_id;phone.outcome='accepted';
          await save(tx,data);return 'sent';
        }
      }
    } catch { /* A missing response does not establish whether the dial was accepted. */ }
    phone.outcome='unconfirmed';
    if (response && [400,401,403,404,422,429].includes(response.status)) {
      phone.outcome='rejected';f.count--;f.next=now+(data.contact?60000:day);
    }
    await save(tx,data);
    return 'failed';
  });
}

export async function receivePhoneResult(body,now=Date.now()) {
  const {complaint,receipt}=body?.webhook_config?.metadata ?? {};
  if (typeof complaint!=='string' || complaint.length>64 || typeof receipt!=='string' ||
      !/^[a-f0-9]{64}$/.test(receipt) || typeof body.attempt_id!=='string' || !body.attempt_id ||
      !['connected','no_answer','busy','failed'].includes(body.status)) return false;
  return store.transaction(async tx=>{
    const data=await locked(tx,complaint);
    const previous=data?.lastPhoneReceipt;
    if (previous && previous.agent===body.app_id && previous.version===body.app_version &&
        previous.attemptId===body.attempt_id && timingSafeEqual(digest(receipt),Buffer.from(previous.hash,'hex'))) return true;
    if (!matches(data,receipt)) return false;
    const phone=data.follow.phone;
    if (phone.agent!==body.app_id || phone.version!==body.app_version ||
        (phone.attemptId && phone.attemptId!==body.attempt_id) || phone.outcome==='rejected') return false;
    if (phone.completed) return true;
    phone.completed=true;phone.attemptId=body.attempt_id;phone.outcome=body.status;
    data.lastPhoneReceipt={hash:phone.hash,agent:phone.agent,version:phone.version,attemptId:phone.attemptId,count:phone.count};
    data.lastPhoneOutcome=body.status;
    const vars=body.final_agent_variables ?? {};
    if (body.status==='connected' && hasCallDestination(data) && (phone.once || data.callback.automated) && data.callback.consentedAt===phone.consentedAt) {
      if (vars.stop_calls===true) data.callback.automated=false;
      else if (vars.resident_confirmed===true) {
        const accepted=answer(data,vars.followup_answer,now,vars.followup_detail);
        if (accepted && vars.followup_answer==='no') {
          // The phone conversation can collect the reason immediately. If it
          // did not, make the clarification eligible for the next delivery.
          if (!answer(data,'detail',now,vars.followup_detail)) data.follow.next=now;
        }
      }
    }
    await save(tx,data);return true;
  });
}
