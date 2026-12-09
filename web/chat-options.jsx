'use client';
import {residentCopy} from './resident-copy.mjs';
import {useState} from 'react';
import {Check,Languages,Phone,X} from './icons';
import {languages,uiLanguage} from '../shared/chat-languages.mjs';

export function LanguagePicker({dialog,value,choose,reset}){
  const copy=residentCopy(value);
  return <dialog className="mode-dialog language-dialog" ref={dialog} aria-labelledby="language-heading"
    onCancel={reset} onClick={e=>{if(e.target===dialog.current){reset();dialog.current.close()}}}>
    <div className="dialog-content">
      <button className="close-button" aria-label="Close" onClick={()=>{reset();dialog.current.close()}}><X size={18}/></button>
      <Languages size={24}/><h2 id="language-heading">{copy.picker||'Choose your language'}</h2>
      {!copy.picker && <p>अपनी भाषा चुनें · اپنی زبان چنیں</p>}
      <div className="language-grid">{languages.map(([key,name,label])=>
        <button key={key} type="button" aria-pressed={value===key} onClick={()=>choose(key)}>
          <span><b lang={key}>{name}</b><small>{key==='en'?copy.extra||'Additional option':label}</small></span>
          {value===key&&<Check size={18}/>}
        </button>)}</div>
      <small>{copy.note||'Regional chats also use Hindi for some questions. Dictation depends on your device.'}</small>
    </div>
  </dialog>;
}
const contactCopy={
  en:['Which mobile number can the officer call about this complaint?','Indian mobile number','Save my number','Skip','Callback number saved.','Remove','Check your 10-digit mobile number.','Could not save the change. Please try again.'],
  hi:['इस शिकायत के लिए अधिकारी आपसे किस मोबाइल नंबर पर संपर्क कर सकते हैं?','मोबाइल नंबर','मेरा नंबर सहेजें','अभी नहीं','कॉल के लिए नंबर सहेजा गया।','हटाएँ','10 अंकों का मोबाइल नंबर जाँचें।','बदलाव सहेजा नहीं गया। फिर कोशिश करें।'],
  ur:['کیا افسر اس شکایت کے بارے میں آپ کو فون کر سکتے ہیں؟','موبائل نمبر','کال کی اجازت دیں','ابھی نہیں','نمبر محفوظ ہو گیا۔','ہٹائیں','دس ہندسوں کا موبائل نمبر چیک کریں۔','تبدیلی محفوظ نہیں ہوئی۔ دوبارہ کوشش کریں۔'],
};
export function CallbackNumber({language,session,reference,saved=false}){
  const t=contactCopy[uiLanguage(language)];
  const [status,setStatus]=useState(saved?'saved':'ask'),[error,setError]=useState(''),[busy,setBusy]=useState(false);
  async function update(event){
    event.preventDefault();
    const phone=status==='saved'?null:new FormData(event.currentTarget).get('number');
    setBusy(true);setError('');
    try{
      const response=await fetch('/api/chat/callback',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({phone,session,reference,consent:phone!==null}),signal:AbortSignal.timeout(12000)});
      if(!response.ok){setError(response.status===400?t[6]:t[7]);return;}
      setStatus(phone===null?'ask':'saved');
    }catch{setError(t[7])}finally{setBusy(false)}
  }
  if(status==='skip')return null;
  return <form onSubmit={update} className="callback-number">
    <label><span><Phone size={16}/>{status==='saved'?t[4]:t[0]}</span>
      {status!=='saved'&&<input name="number" aria-label={t[1]} type="tel" required inputMode="tel" autoComplete="tel" dir="ltr" maxLength={24} placeholder={'+91  ·  '+t[1]}/>}
    </label>
    <div className="ticket-actions"><button disabled={busy}>{status==='saved'?t[5]:t[2]}</button>
    {status!=='saved'&&<button type="button" disabled={busy} onClick={()=>setStatus('skip')}>{t[3]}</button>}</div>
    {error&&<small role="alert">{error}</small>}
  </form>
}
