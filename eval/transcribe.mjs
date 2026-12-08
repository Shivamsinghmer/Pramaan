import { readFileSync, existsSync, appendFileSync, openSync, closeSync, unlinkSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { speechToTextConfigured, transcribeSpeech } from '../server/sarvam-stt.mjs';
import {cases as a} from './up-infrastructure.mjs';
import {cases as b} from './up-community.mjs';
import {cases as c} from './up-jurisdiction.mjs';

const guided=process.argv.includes('--guided');
const path='work/audio/stt.jsonl';
const lock=path+'.lock';
const cap=Number(process.argv[2]);
if (!speechToTextConfigured || !(cap>0 && cap<=75)) throw Error('Pass an authorized cumulative INR limit (max 75) with SARVAM_STT_API_KEY configured.');
const fd=openSync(lock,'wx');
try {
 const logs=existsSync(path)?readFileSync(path,'utf8').trim().split('\n').filter(Boolean).map(JSON.parse):[];
 let seconds=logs.filter(r=>r.reserved).reduce((n,r)=>n+r.reserved,0);
 const completed=new Map(logs.filter(r=>!!r.guided===guided&&r.text!==undefined).map(r=>[r.name,r]));
 const log=row=>appendFileSync(path,JSON.stringify({...row,guided})+'\n');
 const price=s=>s*0.49*1.18/60;
 const jobs=[...a,...b,...c].flatMap(([topic])=>['Hindi','Awadhi','Bhojpuri','Braj','Bundeli','Kannauji','Urdu'].map(lang=>topic+'-'+lang));
 let stopped=false;
 async function worker(){
   while(jobs.length&&!stopped){
     const name=jobs.shift(), base='work/audio/'+name;
     if(!existsSync(base+'.ogg')) {console.log('Generate remaining clips before resuming.');stopped=true;break;}
     const audio=readFileSync(base+'.ogg'), hash=createHash('sha256').update(audio).digest('hex');
     if(completed.get(name)?.hash===hash)continue;
     const reserved=Math.ceil(readFileSync(base+'.wav').length/32000+0.05);
     if(reserved>30 || price(seconds+reserved)>cap){stopped=true;console.log('Duration or budget limit.');break;}
     seconds+=reserved;
     log({name,hash,reserved});
     try {
       const result=await transcribeSpeech(audio,'telegram.ogg',undefined,guided?(name.endsWith('-Urdu')?'ur':'hi'):undefined);
       log({name,hash,...result});completed.set(name,result);
       if(completed.size%35===0)console.log(completed.size,'responses');
     } catch(error){
       log({name,hash,error:error.status||'network'});
       console.log('Stopped on',error.status||error.cause?.code||'network error');
       stopped=true;
     }
     await delay(500);
   }
 }
 await Promise.all([worker(),worker()]);
 console.log('Responses',completed.size,'cumulative INR reserved incl 18% allowance',price(seconds).toFixed(2));
 if(completed.size!==700)process.exitCode=1;
} finally {closeSync(fd);unlinkSync(lock);}
