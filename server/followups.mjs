import {regionalMessage} from './regional-messages.mjs';
import { createHash, randomBytes } from 'node:crypto';
import { categories } from './kanpur.mjs';
import { store } from './store.mjs';

export const day = 86_400_000;
export const webOwner = session => createHash('sha256').update(session).digest('hex');
export function estimate(record) {
  if (record.dueAt) return record.dueAt;
  const start = Date.parse(record.createdAt || record.estimateFrom);
  if (!Number.isFinite(start)) return null;
  const days = Object.values(categories).find(c => c.label === record.category)?.days ?? 7;
  return new Date(start + days * day).toISOString();
}
export const dateLabel = (value, language='en') => new Date(value).toLocaleDateString(language==='hi'?'hi-IN':'en-IN',
  { day:'numeric',month:'short',year:'numeric',timeZone:'Asia/Kolkata' });

export async function save(tx,record) {
  await tx.query('UPDATE pramaan_complaints SET data=$2 WHERE id=$1',[record.id,JSON.stringify(record)]);
}

export function schedule(record, now, phase='progress') {
  record.follow = { phase, count:0, next:now, code:randomBytes(5).toString('hex') };
}

const prompts = {
  progress: ['Has an officer visited, and is work underway?', 'क्या अधिकारी मौके पर आए हैं और काम शुरू हुआ है?'],
  verify: ['The officer submitted completion evidence. Is the issue fixed?', 'अधिकारी ने काम पूरा होने का प्रमाण दिया है। क्या समस्या हल हुई?'],
  reason: ['What still needs attention? Choose the closest answer.', 'क्या बाकी है? कृपया सही स्थिति चुनें।'],
};
const labels = {
  fixed:['Yes, fixed','हाँ, समस्या हल हुई'], no:['No, still open','नहीं, समस्या बाकी है'],
  absent:['No officer visited','अधिकारी नहीं आए'], idle:['Visited, work not started','आए, काम शुरू नहीं हुआ'],
  working:['Work is underway','काम चल रहा है'], incomplete:['Work incomplete','काम अधूरा है'],
  failed:['Problem returned','समस्या वापस आ गई'],
};
const options = {progress:['absent','idle','working'],verify:['fixed','no'],reason:['absent','idle','incomplete','failed','working']};
export function question(data) {
  const { phase, count, code } = data.follow;
  const lang = data.hindi ? 1 : 0;
  return { reference:data.voiceRef || data.id, phase, count, code, text:regionalMessage(data.language,phase)||prompts[phase][lang],
    choices:options[phase].map(value=>({value,label:regionalMessage(data.language,value)||labels[value][lang]})) };
}
export function telegramPrompt(data) {
  const q = question(data);
  return { text:q.reference+(q.count?' · '+q.count+'/5':'')+'\n'+q.text, choices:q.choices.map(c=>c.label+' · '+q.code) };
}
export function answer(data,value,now) {
  const { phase } = data.follow;
  if (!options[phase]?.includes(value)) return false;
  data.updatedAt = new Date(now).toISOString();
  data.feedback = labels[value][0];
  data.feedbackAt = data.updatedAt;
  if (value === 'no') {
    data.status='Disputed';
    data.alert='Resident disputes completion';
    schedule(data,now,'reason');
    // The clarification is a direct reply, not a scheduled reminder.
    data.follow.next=now+day;
    data.follow.shown=true;
    return true;
  }
  data.attempts=data.follow.count;
  delete data.follow;
  if (value === 'fixed') {
    data.status='Resolved';
    delete data.alert;
  } else if (phase === 'reason' || value !== 'working') {
    data.status='Disputed';
    data.alert='Resident reports an issue';
  } else {
    data.status='In progress';
    schedule(data,now+day);
  }
  return true;
}

export async function telegramFeedback(session,text) {
  const match = /^(.+) · ([a-f0-9]{10})$/.exec(text.trim());
  if (!match) return null;
  return store.transaction(async tx=>{
    const {rows:[row]} = await tx.query(`SELECT data FROM pramaan_complaints WHERE data->>'contact'=$1
      AND data->'follow'->>'code'=$2 FOR UPDATE`,[session,match[2]]);
    const data=row?.data;
    const value=data && question(data).choices.find(c=>c.label===match[1])?.value;
    if (!value || !data.follow.shown || !answer(data,value,Date.now())) return {text:'This question is no longer active. यह प्रश्न अब सक्रिय नहीं है।'};
    await save(tx,data);
    if (value==='no') return telegramPrompt(data);
    return {text:regionalMessage(data.language,'thanks')||(data.hindi ? 'धन्यवाद। आपकी प्रतिक्रिया दर्ज हो गई है।' : 'Thank you. Your response has been recorded.')};
  });
}

export async function webInbox(sessions, code, value, now=Date.now()) {
  const owners=sessions.map(s=>webOwner('web:'+s));
  return store.transaction(async tx=>{
    const {rows}=await tx.query(`SELECT data FROM pramaan_complaints
      WHERE data->>'owner'=ANY($1::text[]) AND data ? 'follow' ORDER BY id FOR UPDATE`,[owners]);
    const questions=[];
    let accepted=false;
    for (const {data} of rows) {
      const f=data.follow;
      if (code && f.code===code && f.shown && answer(data,value,now)) {
        accepted=true;
        await save(tx,data);
      } else if (!data.contact && f.next<=now) {
        advance(data,now);
        await save(tx,data);
      }
      if (data.follow?.shown) questions.push(question(data));
    }
    return {questions,accepted};
  });
}

export function advance(data,now) {
  const f=data.follow;
  if (f.count>=5) {
    data.attempts=f.count;
    // The resident already said no. Missing details cannot undo that answer.
    if (f.phase!=='reason') {
      data.status='Not confirmed';
      data.alert='No reply after five reminders';
    }
    data.updatedAt=new Date(now).toISOString();
    delete data.follow;
  } else {
    f.count++;
    f.shown=true;
    f.next=now+day;
  }
}

// SKIP LOCKED lets concurrent workers claim separate cases. Failed sends roll back.
export async function runFollowups(send,now=Date.now(),limit=100,only=null) {
  const totals={sent:0,expired:0,failed:0};
  const {rows}=await store.query(`SELECT id FROM pramaan_complaints WHERE data ? 'follow'
    AND (data->'follow'->>'next')::bigint <= $1 AND
      (data->>'contact' IS NOT NULL OR (data ? 'owner' AND (data->'follow'->>'count')::int >= 5))
    AND ($3::text IS NULL OR id=$3)
    ORDER BY (data->'follow'->>'next')::bigint LIMIT $2`,[now,limit,only]);
  const stop=Date.now()+20000;
  for(const {id} of rows) {
    if(Date.now()>stop) break;
    try {
      const result=await store.transaction(async tx=>{
        const {rows:[row]}=await tx.query('SELECT data FROM pramaan_complaints WHERE id=$1 FOR UPDATE SKIP LOCKED',[id]);
        const data=row?.data;
        if (!data?.follow || data.follow.next>now) return;
        // Only webInbox can present a web reminder. Recheck after acquiring the lock.
        if (!data.contact && data.follow.count<5) return;
        advance(data,now);
        if(data.follow && data.contact) {
          const prompt=telegramPrompt(data);
          await send(data.contact,prompt);
          // One reminder per case. A failed optional copy must never resend the primary.
          if (data.copyContact && data.copyContact!==data.contact) {
            try {
              const note=data.hindi?'जवाब मूल चैट से दें।':'Reply in the original chat.';
              await send(data.copyContact,{text:prompt.text+'\n'+note});
              delete data.copyFailed;
            } catch { data.copyFailed=true; }
          }
        }
        await save(tx,data);
        return data.follow?'sent':'expired';
      });
      if(result) totals[result]++;
    } catch { totals.failed++; }
  }
  return totals;
}
