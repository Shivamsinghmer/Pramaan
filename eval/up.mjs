import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { parseArgs } from 'node:util';
import { cases as infrastructure } from './up-infrastructure.mjs';
import { cases as community } from './up-community.mjs';
import { cases as jurisdiction } from './up-jurisdiction.mjs';

const {values:args}=parseArgs({options:{output:{type:'string'},topic:{type:'string'},language:{type:'string'},quick:{type:'boolean'}}});
const languages=['Hindi','Awadhi','Bhojpuri','Braj','Bundeli','Kannauji','Urdu'];
const topics=[...infrastructure,...community,...jurisdiction];
const queues={water:'city-water',power:'city-power',sanitation:'city-sanitation',roads:'district-intake',ration:'ration-supply',anganwadi:'child-development'};
const labels={water:'Drinking water',power:'Electricity',sanitation:'Sanitation',roads:'Roads',ration:'Ration',anganwadi:'Anganwadi'};
const offices={'city-water':'Urban drinking water','city-power':'Urban electricity','city-sanitation':'Municipal sanitation',
  'district-intake':'District intake and jurisdiction review','ration-supply':'Food and Civil Supplies',
  'child-development':'Child Development','priority-review':'Priority human review'};
const otherCities=['अयोध्या','वाराणसी','प्रयागराज','झाँसी','आगरा','लखनऊ','गोरखपुर','मेरठ','बरेली','मथुरा','अलीगढ़','बाँदा'];
const digest=createHash('sha256').update(JSON.stringify(topics)).digest('hex');
assert.equal(topics.length,100);
assert.equal(new Set(topics.map(row=>row[0])).size,100);
for (const [id,category,priority,sensitive,...texts] of topics) {
  assert.ok(id && (category===null || Object.hasOwn(queues,category)),id);
  assert.ok(['routine','time-sensitive','urgent','emergency'].includes(priority),id);
  assert.equal(typeof sensitive,'boolean',id);
  assert.equal(texts.length,languages.length,id);
  texts.forEach((text,i)=>assert.ok(typeof text==='string' && text.length>10 &&
    (i===6?/\p{Script=Arabic}/u:/\p{Script=Devanagari}/u).test(text),id+' '+languages[i]));
}
for(const i of languages.keys()) assert.equal(new Set(topics.map(row=>row[4+i])).size,100,languages[i]);
const dir=await mkdtemp(join(tmpdir(),'pramaan-up-'));
Object.assign(process.env,{PRAMAAN_DATA_DIR:dir,DATABASE_URL:'',PRAMAAN_STAFF:'',VERCEL_ENV:'test',OPENAI_API_KEY:'',
  LANGCHAIN_TRACING_V2:'false',LANGSMITH_TRACING:'false',LANGSMITH_API_KEY:'',LANGCHAIN_API_KEY:''});
let unexpected=0;
globalThis.fetch=async()=>{unexpected++;throw Error('Outbound request during offline evaluation');};
const {triage}=await import('../server/triage.mjs');
const {sendTurn}=await import('../server/complaints.mjs');
const {store}=await import('../server/store.mjs');
const results=[];
try {
  for(const [index,[topic,category,priority,sensitive,...texts]] of topics.entries()) {
    if(args.topic && topic!==args.topic) continue;
    for(const [i,language] of languages.entries()){
      if(args.language && args.language!==language) continue;
      const description=texts[i];
      const locationText=language==='Urdu'?'گووند نگر':'गोविंद नगर';
      const other=language==='Urdu'?'لکھنؤ':otherCities[index%otherCities.length];
      const desk=priority==='emergency'?'priority-review':queues[category]||'district-intake';
      const status=desk==='priority-review'?'priority_review':desk==='district-intake'?'needs_review':'assigned';
      const issues={};
      const check=(field,actual,expected)=>{if(actual!==expected)issues[field]={actual,expected};};
      const record={topic,language,description,locationText,other,category,priority,sensitive,desk,issues};
      try {
        const local=await triage({description,locationText});
        check('category',local.category,category);
        check('priority',local.priority,priority);
        check('restricted',local.sensitive,sensitive);
        check('location',local.place?.id,'govind-nagar');
        check('desk',local.desk,desk);
        check('status',local.status,status);
        if(sensitive)check('redaction',local.summary,'Service complaint with a restricted allegation');
        const outside=await triage({description,locationText:other});
        check('outsideLocation',outside.place,null);
        check('outsideDesk',outside.desk,priority==='emergency'?'priority-review':'district-intake');
        check('outsideStatus',outside.status,priority==='emergency'?'priority_review':'needs_review');
        if(!args.quick) {
          const session='web:'+randomUUID(), submitId=randomUUID();
          const first=await sendTurn(session,randomUUID(),description,'');
          check('safety',first.text.includes('112'),priority==='emergency');
          let review=await sendTurn(session,randomUUID(),locationText,'');
          const asked=new Set();
          while (review.skip && asked.size<3) {
            check('earlySubmit',!!(review.ticket||review.actions?.includes('submit')),false);
            check('repeatedQuestion',asked.has(review.question),false);
            asked.add(review.question);
            review=await sendTurn(session,randomUUID(),review.skip,'');
          }
          if(priority!=='emergency') check('followup',asked.size>0,true);
          check('review',Boolean(review.actions?.includes('submit') && review.text.includes(description) && review.text.includes(locationText)),true);
          check('beforeConsent',Boolean(first.ticket||review.ticket),false);
          const submit=()=>sendTurn(session,submitId,'','submit');
          const filed=await submit();
          check('receipt',/^PRM-[A-F0-9]{16}$/.test(filed.ticket?.id),true);
          check('retry',(await submit()).ticket?.id,filed.ticket?.id);
          const {rows:[row]}=await store.query('SELECT data FROM pramaan_complaints WHERE id=$1',[filed.ticket?.id||'']);
          check('description',row?.data.description,description);
          check('storedCategory',row?.data.category,labels[category]||'General review');
          check('storedDesk',row?.data.desk,offices[desk]);
          check('storedPriority',row?.data.priority,priority);
          check('storedPrivacy',row?.data.sensitive,sensitive);
          check('eta',Number.isFinite(Date.parse(row?.data.dueAt)),true);
        }
      } catch(error) {record.invalid=error.message;}
      results.push(record);
    }
    if(index%10===9) console.log('Evaluated',results.length,'cases');
  }
  assert.ok(results.length,'No matching cases');
  if(!args.quick) {
    const {rows:[{total}]}=await store.query('SELECT count(*)::int AS total FROM pramaan_complaints');
    assert.equal(total,results.filter(r=>!r.issues.receipt&&!r.invalid).length,'Unexpected complaint writes');
  }
  assert.equal(unexpected,0);
} finally {
  await store.close();
  await rm(dir,{recursive:true,force:true});
}
function score(rows){
  const passed=rows.filter(r=>!r.invalid&&!Object.keys(r.issues).length).length;
  const invalid=rows.filter(r=>r.invalid).length;
  return {passed,failed:rows.length-passed-invalid,invalid,total:rows.length};
}
const summary=score(results);
const byLanguage=Object.fromEntries(languages.map(lang=>[lang,score(results.filter(r=>r.language===lang))]));
console.table(byLanguage);
console.log(summary,'Corpus SHA-256',digest);
if(args.output)await writeFile(args.output,JSON.stringify({digest,quick:Boolean(args.quick),summary,byLanguage,results},null,2)+'\n');
if(summary.failed||summary.invalid)process.exitCode=1;
