'use client';

import {useEffect,useState} from 'react';
import {ThemeToggle} from '../../web/theme-toggle';
import {AudioLines, ChevronDown, ClipboardList, DocumentCheck, FileSearch, MessagesSquare, Phone, Search, ShieldCheck, Telegram} from '../../web/icons';

const suites=[
  ['guided','Voice notes',Telegram,'Sarvam transcribed synthetic Ogg recordings with Hindi or Urdu selected. The Telegram handler processed the recordings and cached transcripts with simulated delivery and typed follow-ups. The replay accepts the suggested interpretation unchanged. A pass checks clarification, routing, immediate emergency guidance and filing. It does not establish transcript accuracy.'],
  ['automatic','Auto detection',AudioLines,'Sarvam selected the language automatically. This replay uses the original cached transcripts and simulated Telegram delivery. The score measures how Pramaan handles the report, including routing and safety. It does not measure language identification accuracy.'],
  ['corrected','After correction',DocumentCheck,'A simulated resident used Edit and typed the original complaint whenever the transcript differed after normalization. This measures recovery with written help, separately from first-pass recognition.'],
  ['web','Web chat',MessagesSquare,'Written reports went through local and out-of-district routing, follow-up questions, explicit consent, saving and duplicate submission checks.'],
  ['callbacks','Voice callbacks',ClipboardList,'The backend received the original written inputs. Tests checked review, refusal without consent, a verified receipt, priority and the stored complaint. These checks did not place calls.'],
  ['live','Live calls',Phone,'No paid Sarvam Voice Agent calls were placed. The audio files passed offline validation. Live testing needs an isolated test agent and a call budget.'],
  ['workflows','Workflows',FileSearch,'Scripted web, Telegram, voice and tracking scenarios used an isolated database and simulated provider responses.'],
  ['tests','Regression tests',ShieldCheck,'Automated checks cover interview behavior, safety, authentication, voice handling, photos and staff workflows.'],
];
const speech=k=>k==='guided'||k==='automatic';
const prior=(r,k)=>k==='automatic'?r.autoPrevious:r.previous;
const words=s=>s.replaceAll('-',' ').replace(/^./,c=>c.toUpperCase());
const rate=(n,total)=>total?Number((100*n/total).toFixed(1))+'%':'—';
const status=(r,k)=>k==='live'?'Not run':k==='tests'?(r.passed?'Passed':'Failed'):k==='workflows'?words(r.result==='pass'?'passed':r.result==='fail'?'failed':r.result):((k==='web'?r.web:r[k].issues).length?'Failed':'Passed');
const labels={clarification:'Transcript confirmation',safety:'Emergency guidance',sensitive:'Privacy flag',category:'Service category',desk:'Assigned desk',priority:'Urgency',unrecognized:'No usable complaint',interview:'Interview stalled',receipt:'Missing receipt',storage:'Saved description',capture:'Captured description',locality:'Locality',review:'Review',invalid:'Invalid test run'};
function Item({row:r,suite:k}){
  const result=status(r,k), outcome=r[k], audio=k==='corrected'?r.guided:outcome;
  const issues=k==='web'?r.web:outcome?.issues;
  return <details className="ev-row">
    <summary><span><b>{r.title||words(r.topic)}</b>{r.description&&<small dir="auto">{r.description}</small>}</span><span>{r.language||r.id||'Test'}</span><strong data-state={result}>{result}</strong><ChevronDown size={16}/></summary>
    <div className="ev-detail">
      {r.topic?<>{audio?.transcript!==undefined&&<p><b>Sarvam transcript</b><bdi>{audio.transcript||'No speech recognized'}</bdi> · {audio.exact?'Exact after normalization':'Wording differs'}</p>}
      {speech(k)&&<p><b>Voice clarification</b>{audio.clarified?'Transcript shown and early submission blocked':'Check failed'}</p>}
      {speech(k)&&<p><b>Previous run</b>{prior(r,k).length?'Failed · '+prior(r,k).map(x=>labels[x]||x).join(' · '):'Passed'}</p>}
      {outcome?.corrected&&<p><b>Correction</b>The simulated resident supplied the written complaint.</p>}
      <p><b>Expected</b>{words(r.category)} · {words(r.priority)} · {words(r.desk)}{r.sensitive?' · Restricted':''}</p>
      <p><b>Observed</b>{k==='live'?'No live recording was submitted.':outcome?.category?[outcome.category,words(outcome.priority),outcome.desk,outcome.sensitive?'Restricted':''].filter(Boolean).join(' · '):result==='Passed'?'All expected checks passed.':'No verified filing.'}</p>
      {outcome?.steps?.length>0&&<p><b>Questions asked</b>{outcome.steps.map(words).join(' → ')}</p>}
      {!!issues?.length&&<p><b>Failed checks</b>{issues.map(x=>labels[x]||x).join(' · ')}</p>}</>:<>
      <p><b>Check</b>{r.title}</p><p><b>Result</b>{result}</p>
      {r.state&&<p><b>Recorded state</b>{Object.entries(r.state).map(([key,count])=>count+' '+key).join(' · ')}</p>}
      {!!r.operations?.length&&<p><b>Operations</b>{r.operations.join(' · ')}</p>}</>}
    </div>
  </details>
}

export default function Results(){
  const [data,setData]=useState(null),[failed,setFailed]=useState(false);
  const [suite,select]=useState('guided'),[query,search]=useState(''),[lang,language]=useState(''),[filter,change]=useState(''),[page,go]=useState(0);
  useEffect(()=>{
    const hash=()=>{const key=location.hash.slice(1);select(suites.some(([s])=>s===key)?key:'guided');search('');language('');change('');go(0)};
    hash();window.addEventListener('hashchange',hash);
    fetch('/reports/evals.json',{cache:'no-cache'}).then(r=>{if(!r.ok)throw Error();return r.json()}).then(setData).catch(()=>setFailed(true));
    return ()=>window.removeEventListener('hashchange',hash);
  },[]);
  if(!data)return <main className="ev-loading">{failed?<p>Results could not load. <a href="/evals">Retry</a></p>:'Loading evaluation results…'}</main>;
  const rowsFor=k=>data[k]||data.rows, rows=rowsFor(suite);
  const [,title,,intro]=suites.find(([key])=>key===suite);
  const pending=suite==='live', multilingual=rows===data.rows;
  const count=(list,k=suite)=>list.filter(r=>status(r,k)==='Passed').length;
  const passed=count(rows), langs=[...new Set(data.rows.map(r=>r.language))];
  const previousPasses=speech(suite)?rows.filter(r=>!prior(r,suite).length).length:0;
  const compare={
    'Previously failed':r=>prior(r,suite).length>0,
    'Fixed':r=>prior(r,suite).length>0&&!r[suite].issues.length,
    'New failure':r=>!prior(r,suite).length&&r[suite].issues.length>0,
    'Emergency mismatch':r=>r[suite].issues.includes('safety'),
    'Privacy mismatch':r=>r[suite].issues.includes('sensitive'),
  };
  const matches=rows.filter(r=>(!lang||r.language===lang)&&(!filter||(speech(suite)&&compare[filter]?compare[filter](r):status(r,suite)===filter))&&
    [r.title,r.id,r.description,r.topic,r.topic&&words(r.topic),r.category,r.priority,r[suite]?.transcript,r[suite]?.issues?.map(x=>x+' '+(labels[x]||'')).join(' ')].join(' ').toLowerCase().includes(query.toLowerCase().trim()));
  const size=20,pages=Math.max(1,Math.ceil(matches.length/size));
  return <div className="ev">
    <header><a className="brand" href="/"><img width="34" height="34" src="/icon.svg" alt=""/>Pramaan</a><span> / </span>Evaluations <ThemeToggle/></header>
    <div className="ev-layout">
      <aside><h2>Test suites</h2><nav aria-label="Test suites">{suites.map(([k,label,Icon])=><a key={k} href={'#'+k} aria-current={k===suite?'page':undefined}>
        <Icon size={18}/>{label}<small>{k==='live'?'Not run':rate(count(rowsFor(k),k),rowsFor(k).length)}</small></a>)}</nav>
        <div className="ev-meta">Synthetic test data<br/>Snapshot · {new Date(data.date).toLocaleDateString('en-GB',{dateStyle:'medium',timeZone:'Asia/Kolkata'})}<a href="/reports/evals.json" download>Download results ↓</a></div>
      </aside>
      <main>
        <div className="ev-title"><h1>{title}</h1><span>{multilingual?'100 topics · 7 varieties':rows.length+' checks'}</span></div>
        <p>{intro}</p>
        <section aria-label="Suite results" className="ev-overview">
          <div><small>{pending?'Call status':'Pass rate'}</small><em>{pending?'Not run':rate(passed,rows.length)}</em>
            {!pending&&<div className="ev-bar"><i style={{width:rate(passed,rows.length)}}/></div>}
            <span>{pending?'700 cases prepared':passed+' passed · '+(rows.length-passed)+' unsuccessful'}</span>
          </div>
          {multilingual&&!pending?<div className="ev-languages">{langs.map(l=>{const list=rows.filter(r=>r.language===l),n=count(list);return <button key={l} aria-pressed={lang===l} onClick={()=>{language(l===lang?'':l);go(0)}}><span>{l}</span><i><b style={{width:rate(n,list.length)}}/></i>{n}/{list.length}</button>})}</div>
          :<p>{pending?'The callback suite verifies filing logic independently.':'Open any row to inspect the individual check and its result.'}</p>}
        </section>
        {['guided','automatic','corrected'].includes(suite)&&<p className="ev-note">Hindi synthesis was used for six Devanagari varieties and Urdu synthesis for Urdu. Native speakers were not recorded. {suite!=='corrected'&&rows.filter(r=>r[suite].exact).length+' of 700 transcripts matched after ignoring punctuation, spacing and case.'}</p>}
        {speech(suite)&&<section className="ev-compare" aria-label="Changes from previous run">
          <p>Pass rate {rate(previousPasses,rows.length)} → {rate(passed,rows.length)} · {rows.filter(r=>r[suite].clarified).length}/{rows.length} paused for confirmation and blocked early submission · No transcript corrections</p>
          {Object.entries(compare).map(([name,test])=><button key={name} aria-pressed={filter===name} onClick={()=>{change(filter===name?'':name);search('');language('');go(0)}}>{name} <b>{rows.filter(test).length}</b></button>)}
        </section>}
        <div className="ev-filter"><label><Search size={17}/><input type="search" aria-label="Search cases" placeholder="Search cases…" value={query} onChange={e=>{search(e.target.value);go(0)}}/></label>
        {multilingual&&<select aria-label="Language" value={lang} onChange={e=>{language(e.target.value);go(0)}}><option value="">All languages</option>{langs.map(l=><option key={l}>{l}</option>)}</select>}
        {!pending&&<select aria-label="Result" value={filter} onChange={e=>{change(e.target.value);go(0)}}><option value="">All results</option>{[...new Set(rows.map(r=>status(r,suite))),...(speech(suite)?Object.keys(compare):[])].map(v=><option key={v}>{v}</option>)}</select>}</div>
        <div className="ev-list"><div className="ev-label"><span>Case · {matches.length}</span><span>{multilingual?'Language':'Type'}</span><span>Result</span></div>
        {matches.slice(page*size,(page+1)*size).map(r=><Item key={suite+(r.title||r.topic+r.language)} row={r} suite={suite}/>)}
        {!matches.length&&<p>No matching cases. Try another language or search term.</p>}</div>
        <footer><button disabled={!page} onClick={()=>go(page-1)}>Previous</button><span aria-live="polite">Page {page+1} of {pages}</span><button disabled={page+1>=pages} onClick={()=>go(page+1)}>Next</button></footer>
      </main>
    </div>
  </div>;
}
