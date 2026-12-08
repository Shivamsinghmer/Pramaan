import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {cases as a} from './up-infrastructure.mjs';
import {cases as b} from './up-community.mjs';
import {cases as c} from './up-jurisdiction.mjs';

// Publish only fields from the synthetic runs. No sessions, IDs, API logs or private staff data.
const read=path=>readFileSync('work/'+path,'utf8');
const json=path=>JSON.parse(read(path+'.json'));
const written=json('up-interview'), topics=[...a,...b,...c];
const autoPrevious=JSON.parse(readFileSync('eval/auto-baseline.json','utf8'));
assert.equal(Object.keys(autoPrevious).length,227);
const previous=JSON.parse(readFileSync('eval/voice-baseline.json','utf8'));
assert.equal(Object.keys(previous).length,126);
assert.equal(written.digest,createHash('sha256').update(JSON.stringify(topics)).digest('hex'));
assert.equal(written.quick,false);
const text=read('audio/workflows.json'), workflows=JSON.parse(text.slice(text.indexOf('{')));
const tap=read('audio/tests.tap');
const tests=[...tap.matchAll(/^(not ok|ok) \d+ - (.+)$/gm)].map(([,status,title])=>({title:title.trim(),passed:status==='ok'}));
assert.equal(tests.length,Number(tap.match(/^# tests (\d+)/m)?.[1]));
const runs={};
for(const name of ['automatic','guided','corrected','callbacks']){
  const f=json('audio/'+name);
  assert.equal(name,f.mode);
  assert.equal(f.results.length,700);
  runs[name]=f.results;
}
const rows=written.results.map((r,i)=>{
  const [topic,category,priority,sensitive,...samples]=topics[Math.floor(i/7)];
  assert.equal(topic,r.topic);assert.equal(samples[i%7],r.description);
  const out={topic,language:r.language,description:r.description,category:category||'general',priority,sensitive,desk:r.desk,web:Object.keys(r.issues)};
  if(r.invalid)out.web.push('invalid');
  out.autoPrevious=autoPrevious[topic+'-'+r.language]||[];
  out.previous=previous[topic+'-'+r.language]||[];
  for(const [name,rows] of Object.entries(runs)){
    const v=rows[i];
    assert.equal(v.name,topic+'-'+r.language);assert.equal(v.original,r.description);
    out[name]={issues:v.issues,category:v.category,priority:v.priority,steps:v.steps,desk:v.desk,sensitive:v.sensitive,
      ...(['automatic','guided'].includes(name)?{transcript:v.transcript,exact:v.exact,clarified:v.clarified}:{}),
      ...(v.corrected?{corrected:true}:{})};
  }
  return out;
});
assert.equal(rows.length,700);
const snapshot={date:new Date().toISOString(),rows,tests,workflows:workflows.cases.map(({id,title,result,state,operations})=>({id,title,result,state,operations:[...new Set(operations)]}))};
mkdirSync('public/reports',{recursive:true});
writeFileSync('public/reports/evals.json',JSON.stringify(snapshot));
console.log('Synthetic snapshot',rows.length,tests.length,snapshot.workflows.length);
