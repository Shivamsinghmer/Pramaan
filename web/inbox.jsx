'use client';
import { useEffect, useState } from 'react';
import { Bell } from 'lucide-react';

const key = 'pramaan-inbox';
function owners() {
  try {
    const data = JSON.parse(localStorage.getItem(key) || '[]');
    return Array.isArray(data) ? data.filter(s=>typeof s==='string').slice(-50) : [];
  } catch { return []; }
}
export function remember(session) {
  try {
    localStorage.setItem(key, JSON.stringify([...new Set([...owners(),session])].slice(-50)));
    window.dispatchEvent(new Event('pramaan-inbox'));
  } catch { /* The receipt still works without browser storage. */ }
}

export function PriorityRequest({ticket,session}) {
  const [open,setOpen]=useState(false);
  const [reply,setReply]=useState('');
  const [busy,setBusy]=useState(false);
  if (!ticket.urgency || ticket.sample || ['Resolved','Awaiting confirmation'].includes(ticket.status)) return null;
  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    try {
      const sessions=[...new Set([...owners(),session])].slice(-50);
      const reason=new FormData(event.currentTarget).get('reason');
      const response=await fetch('/api/priority',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({sessions,reference:ticket.id,reason}),signal:AbortSignal.timeout(12000)});
      const result=await response.json();
      if(!response.ok) throw new Error();
      setReply(result.text);setOpen(false);
    } catch { setReply('Could not send your request. Please retry.'); }
    finally { setBusy(false); }
  }
  return <div>Priority · {ticket.urgency}{ticket.review && ' · Review '+ticket.review}
    {ticket.urgency!=='emergency' && ticket.review!=='pending' && <div><button type="button" onClick={()=>setOpen(!open)}>{open?'Cancel review':'Request priority review'}</button></div>}
    {open && <form className="my-2" onSubmit={submit}><label>What changed? Leave out personal details.
      <textarea name="reason" required minLength={10} maxLength={600} className="block w-full rounded border bg-white p-2"/></label>
      <button disabled={busy}>Send for review</button></form>}
    {reply && <p role="status">{reply}</p>}
  </div>;
}

export default function Inbox() {
  const [questions,setQuestions]=useState([]);
  const [note,setNote]=useState('');
  const [busy,setBusy]=useState(false);
  async function sync(code,value) {
    const sessions=owners();
    if(!sessions.length) return;
    if(code) setBusy(true);
    try {
      const result=await fetch('/api/inbox',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({sessions,code,value}),signal:AbortSignal.timeout(12000)});
      if (!result.ok) throw new Error();
      const data=await result.json();
      setQuestions(data.questions);
      if(code) setNote(data.accepted?'Response recorded. Thank you.':'This question is no longer active.');
    } catch { if(code) setNote('Could not save your reply. Please try again.'); }
    finally { if(code) setBusy(false); }
  }
  useEffect(()=>{
    const refresh=()=>{ if(!document.hidden) void sync(); };
    refresh();
    const timer=setInterval(refresh,60000);
    window.addEventListener('focus',refresh);
    window.addEventListener('pramaan-inbox',refresh);
    document.addEventListener('visibilitychange',refresh);
    return ()=>{clearInterval(timer);window.removeEventListener('focus',refresh);window.removeEventListener('pramaan-inbox',refresh);document.removeEventListener('visibilitychange',refresh);};
  },[]);
  if(!questions.length && !note) return null;
  return <section aria-label="Complaint updates" className="content py-4" aria-live="polite">
    {note && <div className="flex items-center justify-between gap-3 py-2">{note}<button onClick={()=>setNote('')}>Dismiss</button></div>}
    {questions.map(q=><article key={q.code} className="my-2 rounded-xl border border-green-200 bg-white p-5">
      <div className="flex items-center gap-2 text-sm"><Bell size={16}/>{q.reference} · {q.phase==='reason'?'More details':'Follow-up '+q.count+' of 5'}</div>
      <p className="my-3 font-bold">{q.text}</p>
      <div className="flex flex-wrap gap-2">{q.choices.map(c=><button className="rounded-lg bg-emerald-900 px-4 py-2 text-sm text-white" key={c.value} disabled={busy} onClick={()=>sync(q.code,c.value)}>{c.label}</button>)}</div>
    </article>)}
  </section>;
}
