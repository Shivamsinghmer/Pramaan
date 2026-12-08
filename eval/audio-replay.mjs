import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { randomUUID, createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { cases as a } from './up-infrastructure.mjs';
import { cases as b } from './up-community.mjs';
import { cases as c } from './up-jurisdiction.mjs';

const mode=process.argv[2];
assert.ok(['automatic','guided','callbacks','corrected'].includes(mode));
const topics=[...a,...b,...c], languages=['Hindi','Awadhi','Bhojpuri','Braj','Bundeli','Kannauji','Urdu'];
const labels={water:'Drinking water',power:'Electricity',sanitation:'Sanitation',roads:'Roads',ration:'Ration',anganwadi:'Anganwadi'};
const desks={water:'Urban drinking water',power:'Urban electricity',sanitation:'Municipal sanitation',ration:'Food and Civil Supplies',anganwadi:'Child Development'};
const callbacks=mode==='callbacks', guided=mode==='guided'||mode==='corrected';
const recordings=callbacks?[]:readFileSync('work/audio/stt.jsonl','utf8').trim().split('\n').map(JSON.parse);
const clips=new Map(recordings.filter(r=>r.text!==undefined && !!r.guided===guided).map(r=>[r.name,r]));
const dir=mkdtempSync(join(tmpdir(),'pramaan-audio-'));
Object.assign(process.env,{PRAMAAN_DATA_DIR:dir,DATABASE_URL:'',PRAMAAN_STAFF:'',PRAMAAN_TRACKING_PIN_KEY:randomUUID(),TELEGRAM_BOT_TOKEN:'123456:offline_test_credential_only',SARVAM_STT_API_KEY:'offline',VERCEL_ENV:'test',OPENAI_API_KEY:'',LANGCHAIN_TRACING_V2:'false',LANGSMITH_TRACING:'false',LANGSMITH_API_KEY:'',LANGCHAIN_API_KEY:''});
let current, bytes, calls=0;
globalThis.fetch=async(url,options)=>{
  const {hostname,pathname}=new URL(url);
  if(hostname==='api.telegram.org'&&pathname.endsWith('/getFile'))return Response.json({ok:true,result:{file_path:'voice/clip.oga'}});
  if(hostname==='api.telegram.org'&&pathname.endsWith('/voice/clip.oga'))return new Response(bytes);
  if(hostname==='api.sarvam.ai'&&pathname==='/speech-to-text'){
    calls++;
    assert.equal(options.body.get('language_code'),guided?(current.name.endsWith('-Urdu')?'ur-IN':'hi-IN'):'unknown');
    assert.equal(createHash('sha256').update(new Uint8Array(await options.body.get('file').arrayBuffer())).digest('hex'),current.hash);
    return Response.json({transcript:current.text,language_code:({hi:'hi-IN',ur:'ur-IN',en:'en-IN'})[current.language]});
  }
  throw Error('Unexpected external request');
};
const {telegramResponse}=await import('../server/telegram.mjs');
const {sarvamComplaintResponse:voice}=await import('../server/sarvam-complaints.mjs');
const {store}=await import('../server/store.mjs');
const normal=s=>s.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu,'');
const results=[];
try {
 for(const [topic,category,priority,sensitive,...texts] of topics) for(const [i,language] of languages.entries()){
  const name=topic+'-'+language, original=texts[i], ur=language==='Urdu';
  const locationText=ur?'گووند نگر':'गोविंद नगर';
  const issues=[], check=(ok,key)=>{if(!ok)issues.push(key);};
  const row={name,language,original,issues};
  results.push(row);
  try{
   let record;
   if(callbacks){
     const interactionId=randomUUID();
     const input={description:original,locationText,language:ur?'ur':'hi',interactionId};
     const review=await voice('review',input);
     check(review.status===200&&review.data.guidance?.includes('Govind Nagar'),'review');
     check(!!review.data.guidance?.includes('112')===(priority==='emergency'),'safety');
     check((await voice('file',{...input,confirmed:false})).status===400,'consent');
     const filed=await voice('file',{...input,confirmed:true});
     check(/^\d{8}$/.test(filed.data.reference)&&/^\d{8}$/.test(filed.data.pin),'receipt');
     const verified=await voice('status',{reference:filed.data.reference,pin:filed.data.pin});
     check(!!verified.data.lastUpdatedAt,'verification');
     record=(await store.query('SELECT c.data FROM pramaan_complaints c JOIN pramaan_voice_receipts v ON c.id=v.complaint_id WHERE interaction_id=$1',[interactionId])).rows[0]?.data;
   } else {
     current=clips.get(name);
     if(!current){issues.push('missing');continue;}
     row.transcript=current.text;
     row.exact=normal(original)===normal(current.text);
     bytes=readFileSync('work/audio/'+name+'.ogg');
     const id=90000+results.length, session='telegram:'+id;
     let turn=0;
     const send=payload=>telegramResponse({update_id:++turn,message:{chat:{type:'private',id},...(typeof payload==='string'?{text:payload}:payload)}});
     const draft=async()=>(await store.query('SELECT data FROM pramaan_sessions WHERE id=$1',[session])).rows[0]?.data;
     if(guided)await send(ur?'اردو':'हिंदी');
     const before=calls;
     let reply=await send({voice:{duration:8,file_id:name,file_size:bytes.length}});
     check(calls===before+1,'audio');
     let state=await draft();
     let expected=current.text;
     // Try to bypass clarification, then accept the bot's own prediction,
     // never the expected service, urgency or original words from the fixture.
     const guess=reply.reply_markup?.keyboard[0]?.[0]?.text;
     const immediate=!!state?.emergency && reply.text.includes('112');
     if(state?.step==='voiceCheck' && guess){
       const blocked=await send('/submit');
       const held=await draft();
       row.clarified=held?.step==='voiceCheck' && held.description===current.text.normalize("NFKC").trim() &&
         !blocked.text.includes('PRM-') && reply.text.includes(held.description) && reply.text.includes('112') &&
         !!reply.reply_markup.keyboard.flat().some(b=>/खतरा है|فوری خطرہ ہے|immediate danger/i.test(b.text));
       reply=await send(guess);
       state=await draft();
     }
     check(row.clarified,'clarification');
     if(mode==='corrected' && !row.exact){
       // Separate assisted-recovery test. A resident supplies the correct written
       // description after hearing a mismatch. Never count it as ASR accuracy.
       if(state?.description) await send('/edit');
       reply=await send(original);
       state=await draft();
       expected=original;
       row.corrected=true;
     }
     check((row.corrected?reply.text.includes('112'):immediate)===(priority==='emergency'),'safety');
     if(!state?.description){issues.push('unrecognized');continue;}
     check(normal(state.description)===normal(expected),'capture');
     const steps=row.steps=[];
     while(state?.step!=='review' && steps.length<5){
       const answer={location:locationText,site:ur?'اسکول کے پاس':'स्कूल के पास',timing:ur?'کل سے':'कल से',impact:ur?'معلوم نہیں':'पता नहीं'}[state?.step];
       if(!answer||steps.includes(state.step))break;
       check(!reply.text.includes('PRM-'),'premature');
       steps.push(state.step);
       reply=await send(answer);
       state=await draft();
     }
     if(state?.step!=='review'){issues.push('interview');continue;}
     check(reply.text.includes(state.description)&&reply.text.includes(state.locationText),'review');
     const receipt=await send('/submit');
     const ref=receipt.text.match(/PRM-[A-F0-9]{16}/)?.[0];
     if(!ref){issues.push('receipt');continue;}
     record=(await store.query('SELECT data FROM pramaan_complaints WHERE id=$1',[ref])).rows[0]?.data;
     check(normal(record?.description||'')===normal(expected),'storage');
   }
   if(!record){issues.push('storage');continue;}
   row.category=record.category;row.priority=record.priority;row.desk=record.desk;row.sensitive=record.sensitive;
   check(record.location==='Govind Nagar','locality');
   check(record.category===(labels[category]||'General review'),'category');
   check(record.priority===priority,'priority');
   check(record.sensitive===sensitive,'sensitive');
   check(record.desk===(priority==='emergency'?'Priority human review':desks[category]||'District intake and jurisdiction review'),'desk');
  } catch(error){row.invalid=error.message;issues.push('invalid');}
  if(results.length%140===0)console.log('Evaluated',results.length);
 }
} finally {await store.close();rmSync(dir,{recursive:true,force:true});}
const score=rows=>({passed:rows.filter(r=>!r.issues.length).length,exact:callbacks?undefined:rows.filter(r=>r.exact).length,total:rows.length});
const byLanguage=Object.fromEntries(languages.map(l=>[l,score(results.filter(r=>r.language===l))]));
const summary=score(results);
writeFileSync('work/audio/'+mode+'.json',JSON.stringify({mode,byLanguage,summary,results},null,2));
console.table(byLanguage);console.log(summary);
if (summary.passed!==700)process.exitCode=1;
