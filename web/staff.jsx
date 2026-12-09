'use client';

import { useState, useRef, useLayoutEffect, useEffect } from 'react';
import { Meter as AriaMeter, ToggleButtonGroup, ToggleButton } from 'react-aria-components';
import { languages } from '../shared/chat-languages.mjs';
import { ThemeToggle } from './theme-toggle';
import { Brand } from './portal-ui';
import { View, ViewOff, Languages, Bell, DocumentCheck, FileSearch, UserLock, ArrowRight, ArrowRightLeft, BadgeIndianRupee, Check, ClipboardList, Inbox, KeyRound, LogOut, MapPin, RefreshCw, Search, ShieldCheck, X } from './icons';

const languageNames=Object.fromEntries(languages.map(([code,native,name])=>[code,native+' · '+name]));
const types = { status:'Update',transfer: 'Transfer', funding: 'Funding', task: 'Other task' };
const icons = { priority:ShieldCheck,status:Check, transfer: ArrowRightLeft, funding: BadgeIndianRupee, task: ClipboardList };
const priorities = { emergency: 'Emergency', urgent: 'Urgent', 'time-sensitive': 'Time-sensitive', routine: 'Routine' };
const stamp = value => value ? new Date(value).toLocaleString('en-IN', { day:'numeric',month:'short',hour:'numeric',minute:'2-digit',timeZone:'Asia/Kolkata' }) : 'Date unavailable';
const rupees = value => '₹' + value.toLocaleString('en-IN');
const approvalAlert = r => r.state==='pending' && ['funding','transfer','task'].includes(r.kind);
const approvalMessage = r => r.kind==='transfer' ? r.author+' requested a transfer to '+r.destination+'.' :
  r.kind==='funding' ? r.author+' requested '+rupees(r.amount)+' in funding.' : r.author+' requested approval for a task.';
const stateLabel=r=>r.kind==='status' && r.state==='approved' && !r.reviewer?'Posted':r.state;
const requestTitle = r => r.kind === 'priority' ? 'Priority review · '+priorities[r.proposed] : r.kind === 'status' ? (r.proposed==='Awaiting confirmation'?'Work completed · evidence attached':r.proposed) : r.kind === 'transfer' ? 'Transfer to ' + r.destination :
  r.kind === 'funding' ? rupees(r.amount) + ' requested' : 'Task approval';

function RequestForm({ item, desks, pending, send, busy }) {
  const [kind, choose] = useState('status');
  const [stage,setStage] = useState('');
  const [error,setError] = useState('');
  const completing = stage==='Awaiting confirmation';
  const waiting = kind !== 'status' && pending.some(r => r.kind === kind);
  return <form className="staff-form" onSubmit={async e => {
    e.preventDefault();
    const form = e.currentTarget;
    const fields = Object.fromEntries(new FormData(form));
    if (kind === 'funding') fields.amount = Number(fields.amount);
    setError('');
    if (fields.photo && !fields.photo.name) delete fields.photo;
    if (kind==='status' && completing && !fields.photo) return setError('Attach a photo of the completed work.');
    if (fields.photo) {
      if (!fields.photo.size || fields.photo.size>2*1024*1024) return setError('Choose a non-empty photo up to 2 MB.');
      try {
        const reader=new FileReader();
        fields.photo=await new Promise((resolve,reject)=>{
          reader.onload=()=>resolve(reader.result.split(',')[1]);
          reader.onerror=reject;
          reader.readAsDataURL(fields.photo);
        });
      } catch { return setError('Cannot read this photo. Choose another.'); }
    }
    if (await send({ action:'request', complaint:item.id, kind, ...fields }, kind==='status' ? (stage==='Awaiting confirmation'?'Completion recorded. Resident verification requested.':'Progress posted.') : 'Sent to the district head.')) {
      form.reset(); setStage('');
    }
  }}>
    <h3>{kind==='status'?'Post a case update':'Request district approval'}</h3>
    <div className="kind-tabs" role="group" aria-label="Request type" style={{'--active-index':Object.keys(types).indexOf(kind)}}><span className="selected-kind" aria-hidden="true"/>{Object.entries(types).map(([key,label]) => {
      const Icon = icons[key];
      return <button type="button" key={key} aria-pressed={kind === key} onClick={() => {choose(key);setError('');}}><Icon size={16}/>{label}</button>;
    })}</div>
    {waiting ? <p>This request is awaiting a decision. See the history below.</p> : <>
      {kind==='status' && <label>Work status<select name="proposed" required value={stage} onChange={e=>setStage(e.target.value)}>
        <option value="" disabled>Choose an update</option>
        <option>Site visited</option><option>In progress</option>
        <option value="Awaiting confirmation">Work completed — ask resident to confirm</option>
      </select></label>}
      {kind==='status' && <label>{completing?'Completion photo (required)':'Site photo (optional)'}
        <input type="file" required={completing} name="photo" accept="image/jpeg,image/png,image/webp" onChange={()=>setError('')}/>
        <small>{completing?'Show the completed work. The resident will be asked to confirm the repair.':'A photo of the finished work is required when you mark the work completed.'} JPEG, PNG or WebP, up to 2 MB.</small></label>}
      {error && <p role="alert">{error}</p>}
      {kind === 'transfer' && <label>Receiving desk<select name="destination" required defaultValue="">
        <option value="" disabled>Choose a desk</option>
        {Object.entries(desks).filter(([,label]) => label !== item.desk).map(([id,label]) => <option value={id} key={id}>{label}</option>)}
      </select></label>}
      {kind === 'funding' && <label>Amount in rupees<input type="number" name="amount" required min="1" max="999999999" step="1" placeholder="Enter whole rupees"/></label>}
      <label key={kind}>{kind === 'status' ? 'What changed?' : kind === 'task' ? 'Task and reason' : 'Reason for request'}<textarea name="reason" required minLength={5} maxLength={600} placeholder={kind==='status'?'Describe the visit or work completed.':'Describe what is needed and why. Leave out private details.'}/></label>
      <button className="primary" disabled={busy}>{kind==='status' ? (stage==='Awaiting confirmation'?'Submit completion evidence':'Post update') : 'Send for approval'} <ArrowRight size={16}/></button>
    </>}
  </form>;
}

function Request({ request:r, head, send, busy, blocked }) {
  const Icon = icons[r.kind];
  const [photo,setPhoto]=useState('');
  return <article className="staff-request">
    <div className="staff-row"><strong><Icon size={17}/>{requestTitle(r)}</strong><span className={'pill '+r.state}>{stateLabel(r)}</span></div>
    <small>{r.source} · {r.author} · {stamp(r.created)}</small>
    <p>{r.reason}</p>
    {r.hasEvidence && <><button className="secondary" disabled={busy}
      onClick={async()=>setPhoto(photo?'':(await send({action:'evidence',id:r.id}))?.photo || '')}>{photo?'Hide photo':'View evidence'}</button>
      {photo && <img className="my-3 max-h-80 rounded-lg" alt={r.proposed==='Awaiting confirmation'?'Officer completion evidence':'Officer site evidence'} src={'data:image/jpeg;base64,'+photo}/>}</>}
    {r.decision && <div className="verdict"><b>{r.reviewer} · {stamp(r.decided)}</b><p>{r.decision}</p></div>}
    {head && r.state === 'pending' && <form onSubmit={e => {
      e.preventDefault();
      const state = e.nativeEvent.submitter?.value;
      if (state) send({action:'decide',id:r.id,complaint:r.complaint,state,decision:new FormData(e.currentTarget).get('decision')}, 'Request ' + state + '.');
    }}>
      <label>Decision note<textarea required name="decision" minLength={5} maxLength={600} placeholder="Explain your decision to the officer."/></label>
      {blocked && <small>Decide other requests first. If completion and transfer conflict, reject one.</small>}
      <div className="staff-actions"><button className="primary" value="approved" disabled={busy || blocked}><Check size={16}/>Approve</button>
      <button className="secondary" value="rejected" disabled={busy}><X size={16}/>Reject</button></div>
    </form>}
  </article>;
}

// Spectrum UI Status Tracker, with case milestones instead of elapsed percentages.
function CaseTracker({item}) {
  const stages=['Filed','Assigned','Work','Resident','Resolved'];
  const active=item.status==='Resolved'?5:
    ['Awaiting confirmation','Not confirmed'].includes(item.status)?3:
    ['Site visited','In progress','Disputed'].includes(item.status)?2:item.officer?1:0;
  return <ol className="case-track" aria-label="Case progress">
    {stages.map((label,i)=><li key={label} data-done={i<active} aria-current={i===active?'step':undefined}>
      <span>{i<active?<Check size={12}/>:i+1}</span>{label}
    </li>)}
  </ol>;
}

// BoardUI Meter, adapted to show relative workload, never a capacity limit.
function LoadMeter({officer,max}) {
  return <AriaMeter aria-label={officer.id+' relative workload'} value={officer.load} maxValue={max}
    valueLabel={officer.load+' points'} className="desk-meter">
    {({percentage,valueText})=><><span><i style={{width:percentage+'%'}}/></span><b>{valueText}</b></>}
  </AriaMeter>;
}

function Workload({loads,desks,openOfficer}) {
  const max=Math.max(1,...loads.map(o=>o.load));
  return <section className="workload">
    <h2>Department workload</h2>
    <p>Bars compare each officer with the highest current load. An emergency counts as 4 points, urgent 3, time-sensitive 2, routine 1 and resident confirmation ½.</p>
    <div>{Object.values(desks).map(d=>{
      const team=loads.filter(o=>o.desk===d);
      return <section key={d}><h3>{d}<small>{team.length} active</small></h3>
        {team.map(o=><div className="load-line" key={o.id}>
          <button onClick={()=>openOfficer(o.id)}>{o.id}<small>{o.open} open</small><ArrowRight size={14}/></button>
          <LoadMeter officer={o} max={max}/>
        </div>)}
        {!team.length&&<small>No active officer</small>}</section>;
    })}</div>
  </section>;
}

// Keep the server's queue order. Only IDs visible to this officer enter a group.
function groupQueue(cases) {
  const groups=[], byId=new Map();
  for (const report of cases) {
    let group=byId.get(report.id);
    if (!group) {
      group=[];
      groups.push(group);
      for (const id of report.related?.ids || []) byId.set(id,group);
    }
    group.push(report);
  }
  return groups;
}

function CompareReports({reports,active,select}) {
  return <section className="duplicate-comparison" aria-label="Possible duplicate reports">
    <h2>{active.related.issue}</h2>
    <p>{reports.length} possible duplicate reports · {active.location}</p>
    {active.site && <p><MapPin size={14}/> {active.site}</p>}
    <div className="duplicate-members">{reports.map(report=>
      <button type="button" key={report.id} aria-pressed={report.id===active.id} onClick={()=>select(report.id)}>
        <strong>{report.id}</strong><small>{stamp(report.createdAt)} · {report.status}</small>
        <span dir="auto">{report.description}</span>
        <b>{report.id===active.id?'Selected report':'Select report'}</b>
      </button>)}</div>
    <small>Updates and evidence apply to the selected report. Each resident confirms their own resolution.</small>
  </section>;
}

function Dashboard({ data, send, busy, openDemo, initialCase }) {
  const { user, cases, requests, desks, loads } = data;
  const [tab, setTab] = useState(user.demo ? 'all' : 'queue');
  const [selected, select] = useState(initialCase);
  const [query, search] = useState('');
  const [priority, filter] = useState('');
  const pending = requests.filter(r => r.state === 'pending');
  const open = cases.filter(c => c.status !== 'Resolved');
  const queue=groupQueue(open);
  const all=user.demo ? groupQueue(cases) : [];
  const next = open.find(c=>c.status!=='Awaiting confirmation');
  const awaiting = new Set(pending.map(r => r.complaint));
  const resolved=cases.filter(c=>c.status==='Resolved');
  const approvals=cases.filter(c=>awaiting.has(c.id));
  const decisions=requests.filter(r=>r.state!=='pending');
  const approvalAlerts=user.head ? pending.filter(approvalAlert) : [];
  const caseById=new Map(cases.map(c=>[c.id,c]));
  const alerts=[...approvalAlerts.map(r=>({...r,approval:true,priority:caseById.get(r.complaint)?.priority})),...open.filter(c=>c.alert)];
  const latestApproval=approvalAlerts[0];
  const emergency=open.filter(c=>c.priority==='emergency');
  const [owner,setOwner]=useState('');
  const [funding,setFunding]=useState(false);
  const funds=pending.filter(r=>r.kind==='funding');
  const tabs=[
    ...(user.demo?[['all','All cases',ClipboardList,all]]:[]),
    ['queue',user.head?'District queue':'My queue',Inbox,queue],
    ['pending',user.head?'Approvals':'Awaiting approval',DocumentCheck,approvals],
    ['alerts','Alerts',Bell,alerts],['history','Activity',FileSearch,decisions],['resolved','Resolved',Check,resolved],
    ...(user.head?[['workload','Workload',UserLock,loads]]:[]),
  ];
  const [,title,,rows]=tabs.find(([key])=>key===tab);
  const grouped=tab==='queue'||tab==='all';
  const term=query.trim().toLowerCase();
  const matches=c=>(!owner||c.officer===owner)&&(!funding||funds.some(f=>f.complaint===c.id))&&
    (!priority||c.priority===priority)&&[c.id,c.complaint,c.location,c.category,c.desk,c.source,c.destination,c.kind,c.state,c.officer,c.description,c.status,c.reason,c.author,c.related?.issue,languageNames[c.demoLanguage]].join(' ').toLowerCase().includes(term);
  const visible=(grouped?rows:rows.map(r=>[r])).filter(group=>group.some(matches));
  const activeGroup=visible.find(group=>group.some(c=>c.id===selected)) || visible[0];
  const item=activeGroup?.find(c=>c.id===selected) || activeGroup?.find(matches);
  const details=useRef(null),list=useRef(null);
  useLayoutEffect(()=>{
    if(details.current) details.current.scrollTop=0;
    if (initialCase && item?.id===initialCase) {
      const row=list.current?.querySelector('.case-row[aria-pressed=true]');
      if (row) list.current.scrollTop+=row.getBoundingClientRect().top-list.current.getBoundingClientRect().top;
    }
  },[initialCase,item?.id,tab]);
  function navigate(key,options={}){
    setTab(key);select(options.id||'');search('');filter(options.priority||'');setOwner(options.owner||'');setFunding(!!options.funding);
  }
  function showCase(id){
    select(id);
    if(window.matchMedia('(max-width: 800px)').matches) details.current?.focus();
  }
  const history = item ? requests.filter(r => r.complaint === item.id).sort((a,b) => Number(b.state==='pending')-Number(a.state==='pending') || (funding ? Number(b.kind==='funding')-Number(a.kind==='funding') : 0)) : [];
  const waiting = history.filter(r => r.state === 'pending');
  async function reviewRequest(body,message) {
    const ok=await send(body,message);
    // A decision removes the item from Approvals. Keep the reviewed case open.
    if(ok && user.sampleAccess && body.action==='decide') navigate('all',{id:body.complaint});
    return ok;
  }
  const metrics=[
    ['Open cases',open.length,Inbox,'queue',{}],
    ['Emergencies',emergency.length,Bell,'queue',{priority:'emergency'}],
    [user.head?'To approve':'Pending requests',pending.length,DocumentCheck,'pending',{}],
    ['Funding requested',rupees(funds.reduce((sum,r)=>sum+Number(r.amount||0),0)),BadgeIndianRupee,'pending',{funding:true}],
  ];
  return <div className="desk-shell">
    <div className="desk-main">
    <div className="staff-heading">
      <div><small>KANPUR NAGAR · {user.head?'DISTRICT HEAD':'OFFICER'} · {user.id}</small>
        <h1>{user.head?'District overview':desks[user.desk]}</h1></div>
      <div className="desk-tools">
        {user.demo&&<span className="demo-flag">{user.judge?'Demo · Sample cases in this tab only':'Demo workspace · Sample cases only'}</span>}
        <button className="secondary" disabled={busy} onClick={()=>send({action:'load'},'Queue refreshed.')}><RefreshCw size={15}/>Refresh</button>
      </div>
    </div>
    {latestApproval && <div className="staff-notice approval-notice">
      <Bell size={18}/><div role="status"><strong>{approvalMessage(latestApproval)}</strong><small>{latestApproval.source} · {latestApproval.complaint}</small></div>
      <button className="secondary" onClick={()=>navigate('alerts',{id:latestApproval.id})}>Review request</button>
    </div>}
    <div className="desk-stats">{metrics.map(([label,value,Icon,key,options])=>
      <button key={label} onClick={()=>navigate(key,options)}><span>{label}</span><strong>{value}</strong><i><Icon size={19}/></i></button>)}</div>
    <nav className="desk-nav" aria-label="Workspace">{tabs.map(([key,label,Icon,list])=>
      <button key={key} aria-pressed={key===tab} onClick={()=>navigate(key)}><Icon size={16}/>{label}<span>{list.length}</span></button>)}
      {next&&<button className="next-case" onClick={()=>navigate('queue',{id:next.id})}>Next in queue <ArrowRight size={15}/></button>}
    </nav>
    {tab==='workload'?<Workload {...{loads,desks}} openOfficer={owner=>navigate('queue',{owner})}/>:
    <div className="staff-grid">
      <section className="queue-panel" aria-label="Case list">
        <div className="queue-heading"><h2>{funding?'Funding requests':owner||title}</h2><span>{visible.length}</span>
          {(query||priority||owner||funding)&&<button onClick={()=>navigate(tab)}>Clear filters</button>}</div>
        <div className="staff-tools"><label><Search size={16}/><input aria-label="Search queue" type="search" value={query} onChange={e=>{search(e.target.value);select('');}} placeholder={user.demo?"Search case or language":"Search cases"}/></label>
        {tab !== 'history' && <select aria-label="Filter by urgency" value={priority} onChange={e=>{filter(e.target.value);select('');}}><option value="">All priorities</option>{Object.entries(priorities).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select>}</div>

        {!visible.length&&<p className="empty-queue">No items in this view</p>}
        <div ref={list} className="case-list" key={tab+owner+funding+priority+query}>{visible.map(group=>{
          const c=group[0],multiple=group.length>1;
          return <button className="case-row" key={c.id} aria-pressed={group===activeGroup} onClick={()=>showCase(group.find(matches).id)}>
          <span className="staff-row"><b>{multiple?c.related.issue:c.category || requestTitle(c)}</b><span className={'pill '+(c.priority || c.state)}>{priorities[c.priority] || stateLabel(c)}</span></span>
          <span className="queue-address">{c.location || c.complaint}{c.demoLanguage&&<bdi className="report-language">{languageNames[c.demoLanguage].split(' · ')[1]}</bdi>}</span>
          {c.demoLanguage&&<span className="report-preview" lang={c.demoLanguage} dir="auto">{c.description}</span>}
          <small>{multiple?group.length+' reports · Possible duplicates':c.related?'Possible duplicate':null}{c.related?' · ':''}{c.category?(c.alert||(awaiting.has(c.id)?'Pending approval':c.status)):c.author} · {stamp(c.createdAt || c.decided || c.created)}</small>
        </button>})}</div>
      </section>
      <section ref={details} tabIndex={-1} className="case-detail" aria-label="Case details">
        {activeGroup?.length>1 && <CompareReports reports={activeGroup} active={item} select={select}/>}
        {!item ? <div className="staff-empty"><Inbox size={36}/><h2>{query || priority ? 'No matches' : 'Nothing here yet'}</h2><p>{query || priority ? 'Try changing your search or priority.' : 'Refresh to check for new activity.'}</p></div> :
        tab === 'history' ? <><small>{item.complaint}</small><Request key={item.id} request={item} send={send} busy={busy}/></> :
        item.approval ? <><h2>District approval requested</h2><p>{approvalMessage(item)}</p>
          <button className="secondary" onClick={()=>navigate('pending',{id:item.complaint})}>Open case {item.complaint}</button>
          <Request key={item.id} request={item} head={user.head} send={send} busy={busy}
            blocked={item.kind==='transfer' && pending.some(r=>r.complaint===item.complaint && r.id!==item.id)}/>
        </> :
        <div key={item.id} className="desk-reveal">
          <div className="detail-title"><h2>{item.category}</h2><span className={'pill '+item.priority}>{priorities[item.priority]}</span></div>
          <div className="detail-meta"><span className="staff-location"><MapPin size={15}/>{item.location}</span><small>{item.id}</small></div>
          {user.sampleAccess && item.switchKey && <button type="button" className="switch-desk" disabled={busy}
            onClick={()=>openDemo(item.switchKey,item.id)}>
            <ArrowRightLeft size={16}/>{user.head?'Open as assigned officer':'Open as district head'} <code>{item.switchKey}</code>
          </button>}
          <CaseTracker item={item}/>
          <ReportText key={item.id+String(!!item.canTranslate)} {...{item,send,busy}}/>
          {item.hasCallback && <ResidentCallback key={item.id} complaint={item.id} send={send} busy={busy}/>}
          {item.hasPhoto && <ResidentPhoto complaint={item.id} send={send} busy={busy}/>}
          {item.impact && <p>Resident impact · {item.impact}</p>}
          {item.site && <p>Landmark · {item.site}</p>}
          {item.when && <p>Reported timing · {item.when}</p>}
          <dl className="case-facts">{[['Status',item.status],['Assigned to',item.officer||'Unassigned'],['Department',item.desk],['Estimated completion',stamp(item.dueAt)],['Filed',stamp(item.createdAt)],['Follow-ups',(item.attempts||0)+'/5 · '+(user.demo?'Simulated':item.copyFailed?'Second chat delivery failed':item.telegram?(item.phoneEnabled?'Telegram and phone':'Telegram linked'):item.phoneEnabled?'Phone':item.linked?'Web inbox':'No linked channel')],...(item.lastPhoneOutcome?[['Last follow-up call',item.lastPhoneOutcome.replaceAll('_',' ')]]:[])].map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
          {item.related && activeGroup.length===1 && <section className="simulation" aria-label="Possible duplicate reports">
            <h3>Possible duplicate · {item.related.count} other {item.related.count===1?'report':'reports'}</h3>
            <p>{item.related.issue} · Same locality and reported landmark within the past 14 days.</p>
            <p>Check the site before coordinating work. Each resident confirms their own resolution.</p>
            {item.related.ids.map(id=><button type="button" className="secondary" key={id} onClick={()=>navigate('queue',{id})}>View {id}</button>)}
          </section>}
          {item.alert && <p className="staff-notice error">{item.alert}</p>}
          {item.feedback && <p className="mt-3">Resident response · {item.feedback} · {stamp(item.feedbackAt)}</p>}
          {item.simulation && <section className="simulation">
            <h3>Simulate a resident follow-up</h3>
            <p>{item.simulation.text}</p>
            <div className="staff-actions">
              {[...(item.simulation.count || item.simulation.phase==='reason' ? item.simulation.choices : []),
                {value:'remind',label:item.simulation.count===5?'Expire after five reminders':'Simulate next reminder'}].map(choice=>
                <button type="button" className="secondary" key={choice.value} disabled={busy} onClick={()=>send({
                  action:'simulate',complaint:item.id,code:item.simulation.code,count:item.simulation.count,value:choice.value
                },'Demo follow-up updated.')}>{choice.label}</button>)}
            </div>
            {item.simulation.detailPrompt && <form className="staff-form" onSubmit={e=>{
              e.preventDefault();
              send({action:'simulate',complaint:item.id,code:item.simulation.code,count:item.simulation.count,
                value:'detail',detail:new FormData(e.currentTarget).get('detail')},'Resident account added to the district alert.');
            }}><label>{item.simulation.detailPrompt}<textarea name="detail" required minLength={5} maxLength={600}/></label>
              <button className="secondary" disabled={busy}>Send resident reply</button></form>}
          </section>}
          {!user.head && !['Resolved','Awaiting confirmation'].includes(item.status) && <>
            <RequestForm {...{item,desks,send,busy}} pending={waiting}/>
          </>}
          {!!history.length && <h3 className="history-title">Case history</h3>}
          {history.map(r=><Request key={r.id} request={r} head={user.head} send={reviewRequest} busy={busy} blocked={(r.kind==='transfer'||r.proposed==='Awaiting confirmation') && waiting.length>1}/>)}
        </div>}
      </section>
    </div>}
    </div>
  </div>;
}

function ReportText({item,send,busy}) {
  const [mode,setMode]=useState('original');
  const [saved,setSaved]=useState({});
  const [pending,setPending]=useState('');
  const available=item.translations||item.canTranslate;
  const versions={original:item.description,...item.translations,...saved};
  async function choose(target){
    if(versions[target]){setMode(target);return;}
    if(!item.canTranslate||busy)return;
    setPending(target);
    const result=await send({action:'translate',complaint:item.id,target});
    setPending('');
    if(result?.translation){
      setSaved(prev=>({...prev,[target]:result.translation}));
      setMode(target);
    }
  }
  return <section className="report-box" aria-label="Resident report">
    <div className="report-bar">
      <div><Languages size={16}/>{item.demoLanguage?<bdi>{languageNames[item.demoLanguage]}</bdi>:'Resident report'}</div>
      {available&&<div className="report-switch" role="group" aria-label="Translate complaint">
        {Object.entries({original:'Original',hi:'हिंदी',en:'English'}).map(([code,label])=>
          <button type="button" key={code} aria-pressed={mode===code} disabled={busy}
            lang={code==='hi'?'hi':'en'} onClick={()=>choose(code)}>{label}</button>)}
      </div>}
    </div>
    <p className="complaint-text" aria-live="polite" lang={mode==='original'?item.demoLanguage:mode} dir="auto">{versions[mode]||'No description available.'}</p>
    {pending?<small role="status">Translating with Sarvam…</small>:item.canTranslate?
      <small>{mode==='original'?'Translate sends only the report text to Sarvam.':'Machine translation by Sarvam. Check the original before acting.'}</small>:
      !available&&<small>Translation unavailable for this report.</small>}
  </section>;
}

function ResidentCallback({complaint,send,busy}){
  const [details,show]=useState();
  return <div className="my-3">
    <button className="secondary" disabled={busy} onClick={async()=>show(details?null:await send({action:'callback',complaint}))}>{details?'Hide number':'View callback number'}</button>
    {details?.phone&&<p><a href={'tel:'+details.phone}>{details.phone}</a> · {details.source==='telegram'?'Shared via Telegram':details.source==='inbound'?'Incoming caller ID':'Resident supplied, unverified'}</p>}
  </div>
}

function ResidentPhoto({complaint,send,busy}) {
  const [photo,setPhoto]=useState('');
  return <div className="my-3">
    <button className="secondary" disabled={busy} aria-expanded={Boolean(photo)}
      onClick={async()=>setPhoto(photo?'':(await send({action:'report-photo',complaint}))?.photo || '')}>
      {photo?'Hide resident photo':'View resident photo'}
    </button>
    {photo && <figure className="my-2">
      <img className="max-h-96 rounded-lg" alt="Photo submitted by the resident" src={'data:image/jpeg;base64,'+photo}/>
      <figcaption>Scanned for quality and private text. Check that the photo matches the report.</figcaption>
    </figure>}
  </div>;
}

function DemoKeys({entries,selected,choose,busy}) {
  const [filter,setFilter]=useState('');
  const matches=entries.filter(({label,key})=>(label+' '+key).toLowerCase().includes(filter.trim().toLowerCase()));
  return <aside className="demo-keys" aria-label="Demo access keys">
    <div className="key-directory-title"><h2>Demo access keys</h2><span>{entries.length}</span></div>
    <p>Choose a key to fill the sign-in form.</p>
    <div className="desk-filter"><Search size={17}/><input type="search" aria-label="Find a demo desk" placeholder="Search desks or keys" value={filter} onChange={e=>setFilter(e.target.value)}/></div>
    <div className="demo-key-list">
      {matches.map(({label,key})=><button type="button" key={key} disabled={busy} aria-pressed={selected===key} onClick={()=>choose(key)}>
        <span>{label}</span><code>{key}</code>
      </button>)}
      {!matches.length&&<p role="status">No desks found.</p>}
    </div>
  </aside>;
}

export default function Staff() {
  const key = useRef('');
  const sampleSession = useRef('');
  function sampleId() {
    if (!sampleSession.current) {
      try {
        sampleSession.current=sessionStorage.getItem('pramaan-demo-session') || crypto.randomUUID();
        sessionStorage.setItem('pramaan-demo-session',sampleSession.current);
      } catch { sampleSession.current=crypto.randomUUID(); }
    }
    return sampleSession.current;
  }
  const [initialCase,setInitialCase]=useState('');
  const [demo, setDemo] = useState(false);
  const [data,setData] = useState(null);
  const [busy,setBusy] = useState(false);
  const [notice,setNotice] = useState(null);
  useEffect(()=>{
    if (!data?.user.head || busy) return;
    const controller=new AbortController();
    const known=new Set(data.requests.filter(approvalAlert).map(r=>r.id));
    const headers={'Content-Type':'application/json','X-Pramaan-Workspace':demo?'demo':'live',Authorization:'Bearer '+key.current};
    if (demo && data.user.sampleAccess) headers['X-Pramaan-Demo-Session']=sampleSession.current;
    let checking=false;
    async function read(action) {
      const response=await fetch('/api/staff',{method:'POST',headers,body:JSON.stringify({action}),
        signal:AbortSignal.any([controller.signal,AbortSignal.timeout(15000)])});
      if (!response.ok) throw new Error('Refresh unavailable');
      return response.json();
    }
    async function refresh() {
      if (document.hidden || checking || controller.signal.aborted) return;
      checking=true;
      try {
        const {ids,disputeRevision}=await read('approval-alerts');
        if (disputeRevision===data.disputeRevision && ids.length===known.size && ids.every(id=>known.has(id))) return;
        const updated=await read('load');
        if (!controller.signal.aborted) setData(current=>current===data ? updated : current);
      } catch { /* Keep the last view and retry on the next check. */ }
      finally {checking=false;}
    }
    const timer=setInterval(refresh,20000);
    window.addEventListener('focus',refresh);
    document.addEventListener('visibilitychange',refresh);
    return ()=>{
      controller.abort();clearInterval(timer);
      window.removeEventListener('focus',refresh);
      document.removeEventListener('visibilitychange',refresh);
    };
  },[data,demo,busy]);
  function logout() { setInitialCase(''); setSelected(''); setVisible(false); key.current=''; setData(null); setNotice(null); }
  function openDemo(alias,caseId='') {
    if (!entries.some(entry=>entry.key===alias)) return;
    return send({action:'load'},null,true,alias,caseId);
  }
  async function send(body, message, useDemo = demo, accessKey = key.current, caseId = '') {
    if (busy) return false;
    setBusy(true); setNotice(null);
    try {
      const response = await fetch('/api/staff',{method:'POST',headers:{...(useDemo && /^DEMO-\d+$/i.test(accessKey)?{'X-Pramaan-Demo-Session':sampleId()}:{}),'X-Pramaan-Workspace':useDemo?'demo':'live',Authorization:'Bearer '+accessKey,'Content-Type':'application/json'},body:JSON.stringify(body)});
      const result = await response.json();
      if (!response.ok) {
        if ([401,403,503].includes(response.status)) logout();
        setNotice({error:true,text:typeof result === 'string' ? result : 'Unable to complete this action.'});
        return false;
      }
      if (body.action==='translate'||body.action==='evidence' || body.action==='report-photo' || body.action==='callback') return result;
      if (body.action==='load') {
        key.current=accessKey;
        const available=result.user.sampleAccess && result.cases.some(c=>c.id===caseId);
        const fresh=result.user.sampleAccess && !result.user.head && result.cases.find(c=>
          c.status==='Queued for review' && !result.requests.some(r=>r.complaint===c.id && r.state==='pending'));
        setInitialCase(available ? caseId : fresh?.id || '');
      }
      setDemo(useDemo); setData(result); if (message) setNotice({text:message});
      return true;
    } catch { setNotice({error:true,text:'Connection lost. Refresh to check the latest status.'}); return false; }
    finally { setBusy(false); }
  }
  const [visible,setVisible] = useState(false);
  const [entries,setEntries]=useState([]);
  const [selected,setSelected]=useState('');
  const field=useRef(null);
  useEffect(()=>{
    const controller=new AbortController();
    fetch('/api/staff/demo-keys',{signal:controller.signal}).then(r=>r.ok?r.json():[])
      .then(rows=>{if(Array.isArray(rows))setEntries(rows)}).catch(()=>{});
    return ()=>controller.abort();
  },[]);
  function chooseDesk(value) {
    setDemo(true);setNotice(null);setSelected(value);setVisible(false);
    field.current.value=value;
    field.current.focus();
  }
  function changeWorkspace(next) {
    if(next!==demo) {field.current.value='';setSelected('');setVisible(false)}
    setDemo(next);setNotice(null);
  }
  return <main className={data?"staff workspace":"staff sign-in"}>
    <header><div className="staff-wrap staff-row"><Brand/><ThemeToggle/>
      {data ? <div className="staff-row">{!data.user.sampleAccess && <button className="secondary" disabled={busy} onClick={()=>send({action:'load'},null,!demo)}>{demo?'Live cases':'Demo cases'}</button>}<button disabled={busy} onClick={logout}><LogOut size={16}/>Sign out</button></div> : <a href="/" className="resident-link">Resident portal <ArrowRight size={16}/></a>}</div></header>
    <div className="staff-wrap">
      {data && notice && <div className={'staff-notice '+(notice.error?'error':'')} role="alert">{notice.text}<button aria-label="Dismiss" onClick={()=>setNotice(null)}><X size={16}/></button></div>}
      {data ? <Dashboard key={String(demo)+data.user.id} {...{data,send,busy,initialCase,openDemo}}/> : <div className="access-panel">
        {entries.length ? <DemoKeys entries={entries} selected={selected} choose={chooseDesk} busy={busy}/> : <div className="district-print">
          <div className="district-title"><span><MapPin size={15}/> Uttar Pradesh</span>
            <strong>Kanpur Nagar</strong><span lang="hi">कानपुर नगर</span>
          </div>
          <div className="print-sun" aria-hidden="true"/>
          <div className="print-river" aria-hidden="true"/>
        </div>}
        <form className="staff-login" onSubmit={e=>{
          e.preventDefault();
          key.current=new FormData(e.currentTarget).get('key').trim();
          setVisible(false);
          if (!key.current) return setNotice({error:true,text:'Enter your staff access key.'});
          send({action:'load'});
        }}>
          <h1>Officer sign in</h1>
          {entries.length ? <div className="demo-launch">
            <p>Try both roles on the same sample case.</p>
            <div className="demo-roles">
              {[entries.find(e=>e.label.startsWith('Urban drinking water')),entries.find(e=>e.label==='District head')].map((entry,i)=>{
                if(!entry)return null;
                const alias=entry.key;
                const Icon=i===0?Inbox:ShieldCheck;
                return <button type="button" key={alias} disabled={busy} onClick={()=>openDemo(alias)}>
                  <Icon size={19}/><span>{i===0?'Water officer':'District head'}<code>{alias}</code></span><ArrowRight size={16}/>
                </button>;
              })}
            </div>
            <small>Open a demo directly above, or use a staff key below.</small>
          </div> : <p>Use your staff key to access your case queue or district approvals.</p>}
          <fieldset>
            <legend>Workspace</legend>
            <ToggleButtonGroup className="workspace-switch" data-demo={demo} aria-label="Workspace"
              selectionMode="single" disallowEmptySelection isDisabled={busy}
              selectedKeys={[demo?'demo':'live']} onSelectionChange={keys=>changeWorkspace(keys.has('demo'))}>
              {[false,true].map(sample=>{
                const Icon=sample?ClipboardList:Inbox;
                return <ToggleButton key={String(sample)} id={sample?'demo':'live'}><Icon size={17}/>{sample?'Demo cases':'Live cases'}</ToggleButton>
              })}
            </ToggleButtonGroup>
            <p aria-live="polite">{demo?'Practice here without changing live cases.':'Changes here affect real complaints.'}</p>
          </fieldset>
          <label htmlFor="staff-key">Staff access key</label>
          <div className="key-entry">
            <KeyRound size={19}/>
            <input ref={field} onChange={()=>setSelected('')} id="staff-key" type={visible||selected?'text':'password'} name="key" required disabled={busy} autoCapitalize="none" spellCheck={false} autoComplete={selected?'off':'current-password'} placeholder="Enter your access key"  aria-invalid={notice?.error||undefined}/>
            {!selected && <button type="button" aria-label={visible?'Hide access key':'Show access key'} onClick={()=>setVisible(!visible)}>{visible?<ViewOff size={19}/>:<View size={19}/>}</button>}
          </div>
          {notice&&<p className="access-error" role="alert">{notice.text}</p>}
          <button className="primary" disabled={busy}>{busy?'Signing in…':'Open workspace'}<ArrowRight size={18}/></button>
        </form>
      </div>}
    </div>
  </main>;
}
