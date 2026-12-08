'use client';

import { useState, useRef } from 'react';
import { ThemeToggle } from './theme-toggle';
import { Brand } from './portal-ui';
import { ArrowRight, ArrowRightLeft, BadgeIndianRupee, Check, ClipboardList, Inbox, KeyRound, LogOut, MapPin, RefreshCw, Search, ShieldCheck, X } from './icons';

const types = { status:'Update',transfer: 'Transfer', funding: 'Funding', task: 'Other task' };
const icons = { priority:ShieldCheck,status:Check, transfer: ArrowRightLeft, funding: BadgeIndianRupee, task: ClipboardList };
const priorities = { emergency: 'Emergency', urgent: 'Urgent', 'time-sensitive': 'Time-sensitive', routine: 'Routine' };
const stamp = value => value ? new Date(value).toLocaleString('en-IN', { day:'numeric',month:'short',hour:'numeric',minute:'2-digit',timeZone:'Asia/Kolkata' }) : 'Date unavailable';
const rupees = value => '₹' + value.toLocaleString('en-IN');
const requestTitle = r => r.kind === 'priority' ? 'Priority review · '+priorities[r.proposed] : r.kind === 'status' ? (r.proposed==='Awaiting confirmation'?'Work completed · evidence attached':r.proposed) : r.kind === 'transfer' ? 'Transfer to ' + r.destination :
  r.kind === 'funding' ? rupees(r.amount) + ' requested' : 'Task approval';

function RequestForm({ item, desks, pending, send, busy }) {
  const [kind, choose] = useState('status');
  const [stage,setStage] = useState('');
  const [error,setError] = useState('');
  const waiting = pending.some(r => r.kind === kind);
  return <form className="staff-form" onSubmit={async e => {
    e.preventDefault();
    const form = e.currentTarget;
    const fields = Object.fromEntries(new FormData(form));
    if (kind === 'funding') fields.amount = Number(fields.amount);
    setError('');
    if (fields.photo) {
      if (!fields.photo.size || fields.photo.size>2*1024*1024) return setError('Choose a photo up to 2 MB.');
      try {
        const reader=new FileReader();
        fields.photo=await new Promise((resolve,reject)=>{
          reader.onload=()=>resolve(reader.result.split(',')[1]);
          reader.onerror=reject;
          reader.readAsDataURL(fields.photo);
        });
      } catch { return setError('Cannot read this photo. Choose another.'); }
    }
    if (await send({ action:'request', complaint:item.id, kind, ...fields }, 'Sent to the district head.')) {
      form.reset(); setStage('');
    }
  }}>
    <h3>Request district approval</h3>
    <div className="kind-tabs" role="group" aria-label="Request type" style={{'--active-index':Object.keys(types).indexOf(kind)}}><span className="selected-kind" aria-hidden="true"/>{Object.entries(types).map(([key,label]) => {
      const Icon = icons[key];
      return <button type="button" key={key} aria-pressed={kind === key} onClick={() => {choose(key);setError('');}}><Icon size={16}/>{label}</button>;
    })}</div>
    {waiting ? <p>This request is awaiting a decision. See the history below.</p> : <>
      {kind==='status' && <label>Proposed update<select name="proposed" required value={stage} onChange={e=>setStage(e.target.value)}>
        <option value="" disabled>Choose an update</option>
        <option>Site visited</option><option>In progress</option>
        {['Site visited','In progress'].includes(item.status) && <option value="Awaiting confirmation">Work completed — ask resident to confirm</option>}
      </select></label>}
      {kind==='status' && stage==='Awaiting confirmation' && <label>Completion photo · up to 2 MB
        <input type="file" required name="photo" accept="image/jpeg,image/png,image/webp"/>
        <small>Avoid faces, documents and personal details. The district head will review this photo.</small></label>}
      {error && <p role="alert">{error}</p>}
      {kind === 'transfer' && <label>Receiving desk<select name="destination" required defaultValue="">
        <option value="" disabled>Choose a desk</option>
        {Object.entries(desks).filter(([,label]) => label !== item.desk).map(([id,label]) => <option value={id} key={id}>{label}</option>)}
      </select></label>}
      {kind === 'funding' && <label>Amount in rupees<input type="number" name="amount" required min="1" max="999999999" step="1" placeholder="Enter whole rupees"/></label>}
      <label key={kind}>{kind === 'task' ? 'Task and reason' : 'Reason for request'}<textarea name="reason" required minLength={5} maxLength={600} placeholder="Describe what is needed and why. Leave out private details."/></label>
      <button className="primary" disabled={busy}>Send for approval <ArrowRight size={16}/></button>
    </>}
  </form>;
}

function Request({ request:r, head, send, busy, blocked }) {
  const Icon = icons[r.kind];
  const [photo,setPhoto]=useState('');
  return <article className="staff-request">
    <div className="staff-row"><strong><Icon size={17}/>{requestTitle(r)}</strong><span className={'pill '+r.state}>{r.state}</span></div>
    <small>{r.source} · {r.author} · {stamp(r.created)}</small>
    <p>{r.reason}</p>
    {r.proposed==='Awaiting confirmation' && <><button className="secondary" disabled={busy}
      onClick={async()=>setPhoto(photo?'':(await send({action:'evidence',id:r.id}))?.photo || '')}>{photo?'Hide photo':'View evidence'}</button>
      {photo && <img className="my-3 max-h-80 rounded-lg" alt="Officer completion evidence" src={'data:image/jpeg;base64,'+photo}/>}</>}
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

function Dashboard({ data, send, busy }) {
  const { user, cases, requests, desks, loads } = data;
  const [tab, setTab] = useState(user.demo ? 'all' : 'queue');
  const [selected, select] = useState('');
  const [query, search] = useState('');
  const [priority, filter] = useState('');
  const pending = requests.filter(r => r.state === 'pending');
  const open = cases.filter(c => c.status !== 'Resolved');
  const next = open.find(c=>c.status!=='Awaiting confirmation');
  const awaiting = new Set(pending.map(r => r.complaint));
  const tabs = {...(user.demo ? {all:'All cases ('+cases.length+')'} : {}),queue:'Open cases', pending:'Awaiting approval', alerts:'Alerts ('+open.filter(c=>c.alert).length+')', history:'Decisions', resolved:'Resolved'};
  const rows = tab === 'all' ? cases : tab === 'history' ? requests.filter(r => r.state !== 'pending') :
    tab === 'alerts' ? open.filter(c=>c.alert) : tab === 'pending' ? open.filter(c => awaiting.has(c.id)) :
    tab === 'resolved' ? cases.filter(c => c.status === 'Resolved') : open;
  const visible = rows.filter(c => (tab === 'history' || !priority || c.priority === priority) &&
    [c.id,c.complaint,c.location,c.category,c.desk,c.source,c.destination,c.kind,c.state,c.officer].join(' ').toLowerCase().includes(query.trim().toLowerCase()));
  const item = visible.find(c => c.id === selected) || visible[0];
  const history = item ? requests.filter(r => r.complaint === item.id).sort((a,b) => Number(b.state==='pending')-Number(a.state==='pending')) : [];
  const waiting = history.filter(r => r.state === 'pending');
  return <>
    {user.demo && <div className="demo-banner"><strong>Demo workspace</strong> Sample reports and evidence. No residents will be contacted.</div>}
    <div className="staff-heading"><div><small>KANPUR NAGAR / {user.head ? 'DISTRICT HEAD' : 'OFFICER'}</small>
      <h1>{user.head ? 'District overview' : desks[user.desk]}</h1></div>
      <button className="secondary" disabled={busy} onClick={() => send({action:'load'}, 'Queue refreshed.')}><RefreshCw size={15}/>Refresh</button>
    </div>
    <div className="staff-metrics">{[['Open cases',open.length],['Emergencies',open.filter(c=>c.priority==='emergency').length],['Pending requests',pending.length],['Funding requested',rupees(pending.reduce((sum,r)=>sum+(r.amount||0),0))]].map(([label,count]) =>
      <div key={label}><span>{label}</span><b>{count}</b></div>)}</div>
    {user.head && <details className="mt-4 rounded-xl border border-border bg-popover p-4">
      <summary className="cursor-pointer font-bold">Department workload · {loads.length} active officers</summary>
      <p className="my-3 text-sm">Emergency 4 points · Urgent 3 · Time-sensitive 2 · Routine 1 · Awaiting confirmation ½</p>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{Object.values(desks).map(d=>{
        const team=loads.filter(o=>o.desk===d);
        return <div key={d} className="rounded-lg bg-card p-3"><b>{d} · {team.length}</b>
          {team.map(o=><button key={o.id} className="mt-2 text-sm text-foreground" onClick={()=>{setTab('queue');filter('');search(o.id);select('');}}>{o.id} · {o.open} open · {o.load} pts</button>)}
          {!team.length && <small>No active officer</small>}</div>;
      })}</div>
    </details>}
    {next && <button className="mt-4 text-left text-foreground" onClick={()=>{setTab('queue');filter('');search('');select(next.id);}}>Next case · {priorities[next.priority]} · {next.category} · {next.location} <ArrowRight size={15}/></button>}
    <div className="staff-tabs">{Object.entries(tabs).map(([key,label])=><button key={key} aria-pressed={key===tab} onClick={()=>{ setTab(key);select('');search('');filter(''); }}>{label}</button>)}</div>
    <div className="staff-grid">
      <section className="queue-panel" aria-label="Case list">
        <div className="staff-tools"><label><Search size={16}/><input aria-label="Search queue" type="search" value={query} onChange={e=>search(e.target.value)} placeholder="Search cases"/></label>
        {tab !== 'history' && <select aria-label="Filter by urgency" value={priority} onChange={e=>filter(e.target.value)}><option value="">All priorities</option>{Object.entries(priorities).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select>}</div>
        <small className="queue-label">{visible.length} {tab==='history' ? 'decisions' : 'cases · Highest urgency first, then oldest'}</small>
        <div className="case-list">{visible.map(c=><button className="case-row" key={c.id} aria-pressed={c===item} onClick={()=>select(c.id)}>
          <span className="staff-row"><span className={'pill '+(c.priority || c.state)}>{priorities[c.priority] || c.state}</span><small>{stamp(c.createdAt || c.decided)}</small></span>
          <b>{c.category || requestTitle(c)}</b><span>{c.location || c.complaint}</span>
          {c.category && <small>{c.id}{awaiting.has(c.id) ? ' · Pending approval' : ''}<br/>{c.alert || c.status} · Due {c.dueAt ? stamp(c.dueAt) : 'unknown'}</small>}
        </button>)}</div>
      </section>
      <section className="case-detail" aria-label="Case details">
        {!item ? <div className="staff-empty"><Inbox size={36}/><h2>{query || priority ? 'No matches' : 'Nothing here yet'}</h2><p>{query || priority ? 'Try changing your search or priority.' : 'Refresh to check for new activity.'}</p></div> :
        tab === 'history' ? <><small>{item.complaint}</small><Request key={item.id} request={item} send={send} busy={busy}/></> :
        <div key={item.id}>
          <div className="staff-row"><small>{item.id}</small><span className={'pill '+item.priority}>{priorities[item.priority]}</span></div>
          <h2>{item.category}</h2><div className="staff-location"><MapPin size={16}/>{item.location}</div>
          <p className="complaint-text">{item.description || 'No description available.'}</p>
          {item.hasCallback && <ResidentCallback key={item.id} complaint={item.id} send={send} busy={busy}/>}
          {item.hasPhoto && <ResidentPhoto complaint={item.id} send={send} busy={busy}/>}
          {item.impact && <p>Resident impact · {item.impact}</p>}
          {item.site && <p>Landmark · {item.site}</p>}
          {item.when && <p>Reported timing · {item.when}</p>}
          <small>{item.desk} · {item.status} · {stamp(item.createdAt)}</small>
          <p className="mt-3">Assigned to · {item.officer || 'Unassigned'}</p>
          <p>Estimated completion · {stamp(item.dueAt)}</p>
          <small>{user.demo ? 'Simulated resident' : item.linked ? 'Resident linked' : 'No resident channel linked'} · {item.attempts || 0}/5 follow-ups</small>
          {item.alert && <p className="staff-notice error">{item.alert}</p>}
          {item.feedback && <p className="mt-3">Resident response · {item.feedback} · {stamp(item.feedbackAt)}</p>}
          {item.simulation && !waiting.length && <section className="simulation">
            <h3>Simulate a resident follow-up</h3>
            <p>{item.simulation.text}</p>
            <div className="staff-actions">
              {[...(item.simulation.count || item.simulation.phase==='reason' ? item.simulation.choices : []),
                {value:'remind',label:item.simulation.count===5?'Expire after five reminders':'Simulate next reminder'}].map(choice=>
                <button type="button" className="secondary" key={choice.value} disabled={busy} onClick={()=>send({
                  action:'simulate',complaint:item.id,code:item.simulation.code,count:item.simulation.count,value:choice.value
                },'Demo follow-up updated.')}>{choice.label}</button>)}
            </div>
          </section>}
          {!user.head && !['Resolved','Awaiting confirmation'].includes(item.status) && <>
            <RequestForm {...{item,desks,send,busy}} pending={waiting}/>
          </>}
          {!!history.length && <h3 className="history-title">Request history</h3>}
          {history.map(r=><Request key={r.id} request={r} head={user.head} send={send} busy={busy} blocked={(r.kind==='transfer'||r.proposed==='Awaiting confirmation') && waiting.length>1}/>)}
        </div>}
      </section>
    </div>
  </>;
}

function ResidentCallback({complaint,send,busy}){
  const [details,show]=useState();
  return <div className="my-3">
    <button className="secondary" disabled={busy} onClick={async()=>show(details?null:await send({action:'callback',complaint}))}>{details?'Hide number':'View callback number'}</button>
    {details?.phone&&<p><a href={'tel:'+details.phone}>{details.phone}</a> · {details.source==='telegram'?'Shared via Telegram':'Resident supplied, unverified'}</p>}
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

export default function Staff() {
  const key = useRef('');
  const [demo, setDemo] = useState(false);
  const [data,setData] = useState(null);
  const [busy,setBusy] = useState(false);
  const [notice,setNotice] = useState(null);
  function logout() { key.current=''; setData(null); setNotice(null); }
  async function send(body, message, useDemo = demo) {
    if (busy) return false;
    setBusy(true); setNotice(null);
    try {
      const response = await fetch('/api/staff',{method:'POST',headers:{'X-Pramaan-Workspace':useDemo?'demo':'live',Authorization:'Bearer '+key.current,'Content-Type':'application/json'},body:JSON.stringify(body)});
      const result = await response.json();
      if (!response.ok) {
        if ([401,403,503].includes(response.status)) logout();
        setNotice({error:true,text:typeof result === 'string' ? result : 'Unable to complete this action.'});
        return false;
      }
      if (body.action==='evidence' || body.action==='report-photo' || body.action==='callback') return result;
      setDemo(useDemo); setData(result); if (message) setNotice({text:message});
      return true;
    } catch { setNotice({error:true,text:'Connection lost. Refresh to check the latest status.'}); return false; }
    finally { setBusy(false); }
  }
  return <main className="staff">
    <header><div className="staff-wrap staff-row"><Brand/><ThemeToggle/>
      {data ? <div className="staff-row"><button className="secondary" disabled={busy} onClick={()=>send({action:'load'},null,!demo)}>{demo?'Live cases':'Demo cases'}</button><button disabled={busy} onClick={logout}><LogOut size={16}/>Sign out</button></div> : <a href="/" className="resident-link">Resident portal <ArrowRight size={16}/></a>}</div></header>
    <div className="staff-wrap">
      {notice && <div className={'staff-notice '+(notice.error?'error':'')} role="alert">{notice.text}<button aria-label="Dismiss" onClick={()=>setNotice(null)}><X size={16}/></button></div>}
      {data ? <Dashboard key={String(demo)} {...{data,send,busy}}/> : <form className="staff-login" onSubmit={e=>{e.preventDefault();key.current=new FormData(e.currentTarget).get('key').trim();send({action:'load'});}}>
        <span className="staff-shield"><ShieldCheck size={30}/></span><small>KANPUR NAGAR</small>
        <h1>Officer sign in</h1><p>Use your assigned key to open your officer queue or district approval desk.</p>
        <div className="workspace-switch" role="group" aria-label="Workspace">
          <button type="button" disabled={busy} aria-pressed={!demo} onClick={()=>setDemo(false)}>Live cases</button>
          <button type="button" disabled={busy} aria-pressed={demo} onClick={()=>setDemo(true)}>Demo cases</button>
        </div>
        {demo && <p className="demo-caption">Practise with sample cases. Changes stay in the demo workspace.</p>}
        <label>Staff access key<input type="password" name="key" required autoComplete="current-password" placeholder="Enter your private key"/></label>
        <button className="primary" disabled={busy}><KeyRound size={17}/>{busy?'Signing in…':'Open workspace'}</button>
      </form>}
    </div>
  </main>;
}
