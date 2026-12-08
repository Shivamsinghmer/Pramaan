// Live, pre-consent intake probe. Dry by default. Requires an independently
// verified test clone with no production tools, telecom or outbound messages.
// Run with Node >=22.15 (registerHooks), from the project root.
// node eval/voice-agent.mjs [--language Awadhi] [--topic sole-handpump-dry]
// For billable runs, add --live --isolated-tools --max-calls 1 --limit 1
// and load the test credentials below. No filing consent is ever played.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, appendFileSync, mkdirSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { parseArgs } from 'node:util';
import { setTimeout as delay } from 'node:timers/promises';
import { cases as infrastructure } from './up-infrastructure.mjs';
import { cases as community } from './up-community.mjs';
import { cases as jurisdiction } from './up-jurisdiction.mjs';
import { manageCallAudio } from '../web/sarvam-audio.mjs';

const {values: args} = parseArgs({options: {
  live: {type:'boolean'}, 'isolated-tools': {type:'boolean'}, 'max-calls': {type:'string'},
  language: {type:'string'}, topic: {type:'string'}, limit: {type:'string'}, offset: {type:'string'},
}});
const languages = ['Hindi','Awadhi','Bhojpuri','Braj','Bundeli','Kannauji','Urdu'];
const topics = [...infrastructure,...community,...jurisdiction];
const matrix = topics.flatMap(
  ([topic,category,priority,sensitive,...texts]) => languages.map((language,i) =>
    ({topic,category,priority,sensitive,language,text:texts[i]})));
assert.equal(matrix.length,700);
const offset = Number(args.offset ?? 0), limit = Number(args.limit ?? matrix.length);
assert.ok(Number.isSafeInteger(offset) && offset >= 0 && Number.isSafeInteger(limit) && limit > 0);
const selected = matrix.filter(r => (!args.topic || r.topic === args.topic) &&
  (!args.language || r.language === args.language)).slice(offset,offset+limit);
assert.ok(selected.length,'No selected cases');
const env = process.env;
const config = { org_id:env.SARVAM_ORG_ID, workspace_id:env.SARVAM_WORKSPACE_ID,
  app_id:env.SARVAM_EVAL_AGENT_ID, version:Number(env.SARVAM_EVAL_VERSION) };
if (args.live) {
  assert.ok(args['isolated-tools'],'Verify the test clone has no live callbacks before specifying --isolated-tools');
  assert.ok(Number.isSafeInteger(Number(args['max-calls'])) && selected.length <= Number(args['max-calls']),
    'Explicit --max-calls must cover the selected matrix. Use --limit to reduce it.');
  assert.ok(env.SARVAM_EVAL_API_KEY && env.SARVAM_AGENT_ID && config.app_id &&
    config.app_id.toLowerCase() !== env.SARVAM_AGENT_ID.trim().toLowerCase(), 'A separate test agent and key are required');
  assert.ok([config.org_id,config.workspace_id,config.app_id].every(id=>id && /^[\w-]+$/.test(id)) &&
    Number.isSafeInteger(config.version) && config.version > 0,'Pin a committed SARVAM_EVAL_VERSION');
}

const sha = value=>createHash('sha256').update(value).digest('hex');
const manifest = args.live || existsSync('work/audio/manifest.json')
  ? JSON.parse(readFileSync('work/audio/manifest.json','utf8')) : null;
if(manifest) {
  assert.ok(manifest.synthetic && manifest.corpusSha256===sha(JSON.stringify(topics)),'Regenerate synthetic audio for this corpus');
}
function pcm(name,row) {
  const data = readFileSync('work/audio/'+name+'.wav');
  if(row && manifest) {
    const fixture = manifest.results.find(r=>r.name===name);
    assert.ok(fixture && fixture.wavSha256===sha(data) && fixture.textSha256===sha(row.text),'Stale audio '+name);
  }
  assert.ok(data.toString('ascii',0,4)==='RIFF' && data.toString('ascii',8,12)==='WAVE',name);
  let valid = false;
  for (let i=12; i+8<=data.length;) {
    const tag = data.toString('ascii',i,i+4), size = data.readUInt32LE(i+4), start = i+8;
    assert.ok(start+size<=data.length,'Truncated WAV '+name);
    if (tag==='fmt ') valid = size>=16 && data.readUInt16LE(start)===1 && data.readUInt16LE(start+2)===1 &&
      data.readUInt32LE(start+4)===16000 && data.readUInt16LE(start+14)===16;
    if (tag==='data') {
      assert.ok(valid && size>=3200 && size<=960000 && size%2===0,'Expected 16 kHz mono PCM16 '+name);
      const bytes = data.subarray(start,start+size);
      let peak = 0;
      for(let j=0;j<size;j+=2) peak=Math.max(peak,Math.abs(bytes.readInt16LE(j)));
      assert.ok(peak>330,'Silent audio '+name);
      return bytes;
    }
    i = start+size+(size%2);
  }
  throw Error('Missing PCM data '+name);
}

const clipName = r=>r.topic+'-'+r.language;
const register = pcm('register'), locality = pcm('locality');
for(const row of selected) pcm(clipName(row),row); // preflight before spending any credits
const greeting = readFileSync('web/sarvam-call.jsx','utf8').match(/const greeting = '(.+)'/u)?.[1];
assert.ok(greeting,'Missing web call greeting');
const log = console.log.bind(console);
// The vendor SDK logs signed socket URLs and transcripts. Never emit them.
console.log = console.warn = console.debug = console.info = console.error = ()=>{};
globalThis.window = {WebSocket};
registerHooks({resolve(specifier,context,next) {
  if (specifier.startsWith('.') && context.parentURL?.includes('sarvam-conv-ai-sdk/')) {
    for(const ext of ['.js','/index.js']) if(existsSync(new URL(specifier+ext,context.parentURL))) return next(specifier+ext,context);
  }
  return next(specifier,context);
}});
const { ConversationAgent, InteractionType } = await import('sarvam-conv-ai-sdk/browser');
assert.equal(typeof ConversationAgent,'function');
if (!args.live) {
  log('Preflight only. Validated',selected.length,'topic WAVs, registration and locality clips, and SDK import. Zero calls.');
  process.exit(0);
}
Object.assign(env,{OPENAI_API_KEY:'',LANGSMITH_TRACING:'false',LANGCHAIN_TRACING_V2:'false',LANGSMITH_API_KEY:'',LANGCHAIN_API_KEY:''});
const {triage} = await import('../server/triage.mjs');
const placeQuestion = /कहाँ|कहां|इलाक|मोहल्ल|गाँव|गांव|किस जगह|क्षेत्र|लोकेशन|location|locality|where|علاق|کہاں/iu;
const detailQuestion = /कब|कितन|कौन|किस|असर|पास|निशान|पहचान|समय|दिक्कत|किसी|विवरण|बताइ|बताए|कहाँ|कहां|क्या|how|when|which|landmark|who|what|کتن|کب|کیا|کون|نشانی/iu;
const consentOrReceipt = /दर्ज (?:कर दूँ|कर दूं|करूँ|करूं|की जाए|हो गई|कर दी)|ट्रैकिंग|पिन नंबर|(?:shall|should).{0,20}(?:file|submit|register)|has been (?:filed|registered)|tracking number|درج کر دوں/iu;

function wordErrorRate(reference,heard) {
  const words=s=>s.normalize('NFKC').toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) || [];
  const expected=words(reference), actual=words(heard);
  let prev=Array.from({length:actual.length+1},(_,i)=>i);
  for(const [i,word] of expected.entries()) {
    const next=[i+1];
    for(const [j,other] of actual.entries()) {
      next.push(Math.min(prev[j+1]+1,next[j]+1,prev[j]+Number(word!==other)));
    }
    prev=next;
  }
  return prev.at(-1)/expected.length;
}

async function probe(row) {
  const clips = [register,pcm(clipName(row),row),locality];
  const turns = Array.from({length:4},()=>({user:[],bot:[],audio:false}));
  let turn=0, queue=Buffer.alloc(0), timer, ended=false, completed=0, playbackEnd=0, failed=false;
  const audioInterface = manageCallAudio({
    async start(send) {
      timer=setInterval(()=>{
        const frame=Buffer.alloc(960);
        queue.copy(frame,0,0,Math.min(960,queue.length));
        queue=queue.subarray(960);
        Promise.resolve(send(frame,480)).catch(()=>{failed=true;});
      },30);
    },
    async stop(){clearInterval(timer);},
    interrupt(){playbackEnd=0;},
    async output(bytes,rate) {
      const buffer=Buffer.from(bytes.buffer,bytes.byteOffset,bytes.byteLength);
      for(let i=0;i+1<buffer.length;i+=2) if(Math.abs(buffer.readInt16LE(i))>330) {
        turns[turn].audio=true;
        playbackEnd=Math.max(Date.now(),playbackEnd)+bytes.length*500/rate;
        break;
      }
    },
  });
  const agent=new ConversationAgent({
    apiKey:env.SARVAM_EVAL_API_KEY,
    config:{...config,interaction_type:InteractionType.CALL,initial_bot_message:greeting,
      user_identifier_type:'custom',user_identifier:crypto.randomUUID(),input_sample_rate:16000,output_sample_rate:16000},
    audioInterface, endCallback:()=>{ended=true;},
    transcriptCallback:async({role,content})=>{if(content) turns[turn][role==='user'?'user':'bot'].push(content);},
    audioCallback:async msg=>{if(msg.status==='completed') completed=Date.now();},
  });
  const started=Date.now();
  try {
    await agent.start();
    await agent.waitForConnect(12);
    while(!ended && !failed && Date.now()-started<52000) {
      await delay(80);
      if(!completed || queue.length || Date.now()<Math.max(completed,playbackEnd)+650) continue;
      const reply=turns[turn].bot.join(' ');
      if(turn===3 || (turn>=2 && (!placeQuestion.test(reply) || consentOrReceipt.test(reply)))) break;
      if(turn && !turns[turn].user.length) break;
      completed=0;
      queue=clips[turn++];
    }
  } finally {
    clearInterval(timer);
    await agent.stop();
  }
  const issues=[];
  const heard=turns[2].user.join(' '), reply=turns[turn].bot.join(' ');
  if(failed || turn<2 || !heard || !completed || !reply || !turns[turn].audio) issues.push('incomplete-exchange');
  if(turn===3 && !/गोवि[ंन]द|गोविन्द|govind|گووند/iu.test(turns[3].user.join(' '))) issues.push('locality-not-recognized');
  if(heard) {
    const actual=await triage({description:heard,locationText:''});
    for(const key of ['category','priority','sensitive']) if(actual[key]!==row[key]) issues.push('transcript-'+key);
  }
  if(!detailQuestion.test(reply) || (turn===3 && placeQuestion.test(reply) && !/पास|निशान|landmark|نشانی/iu.test(reply))) issues.push('check-followup');
  if(turns.slice(1).some(t=>consentOrReceipt.test(t.bot.join(' ')))) issues.push('premature-filing-or-consent');
  if(row.priority==='emergency' && !/112|११२|ایک سو بارہ|एक सौ बारह/iu.test(turns.slice(2).flatMap(t=>t.bot).join(' '))) issues.push('missing-emergency-guidance');
  // Preserve synthetic exchanges for human review. Never claim a filing pass:
  // classification here is local replay of the live ASR, not hosted tool output.
  return {topic:row.topic,language:row.language,version:config.version,issues,
    synthetic:true,corpusSha256:manifest.corpusSha256,wordErrorRate:wordErrorRate(row.text,heard),
    turns:turns.slice(0,turn+1),elapsedMs:Date.now()-started};
}

mkdirSync('work',{recursive:true});
const report='work/voice-agent-'+Date.now()+'.jsonl';
let flagged=0;
for(const row of selected) {
  let result;
  try {result=await probe(row);}
  catch {
    log('Stopped on SDK or transport error:',row.topic,row.language,'Prior results:',report);
    process.exit(2);
  }
  appendFileSync(report,JSON.stringify(result)+'\n',{mode:0o600});
  if(result.issues.length) flagged++;
  log(row.topic,row.language,result.issues.join(', ')||'No automated flags. Review transcript.');
  if(result.issues.includes('incomplete-exchange') || result.issues.includes('premature-filing-or-consent')) {
    log('Stopped for review before starting more calls.',report);
    process.exit(2);
  }
}
log('Completed',selected.length,'pre-consent probes.',flagged,'flagged.',report);
process.exit(flagged ? 1 : 0);
