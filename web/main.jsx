'use client';

import { usePathname, useRouter } from 'next/navigation';
import { ThemeToggle } from './theme-toggle';
import {LanguagePicker, CallbackNumber} from './chat-options';
import {residentCopy,translator} from './resident-copy.mjs';
import {languages, validLanguage, chatControls, speechLocale, voiceGreeting, serviceQuestion} from '../shared/chat-languages.mjs';
import OrbitalCards from '../components/velox/orbital-cards/OrbitalCards';
import { useDictation, appendSpeech } from './use-dictation';
import { useComposerReveal } from './use-composer-reveal';
import { useEffect, useRef, useState } from 'react';
import {
  ArrowUp, ArrowUpRight, Check, ChatQuestion, ClipboardList, Copy, FileSearch, IconSwap, ExternalLink, MapPin,
  ChevronDown, Menu, MessagesSquare, Mic, Languages, Phone, PhoneOff, UserLock, X, SquarePen, RotateCcw, ImageAdd,
} from './icons';
import { Brand, Mark, Questions, HowItWorks, AgentThinking, StatusTracker, TelegramIcon } from './portal-ui';
import SarvamCall from './sarvam-call';
import Inbox, { remember, PriorityRequest } from './inbox';

const englishServices = [
  ["chat-circle-dots", "Drinking water", "The only handpump in our lane has been dry for a week."],
  ["lightning", "Electricity", "Power cuts every evening stop the water pump in our building."],
  ["ruler", "Roads", "A trench outside the school is forcing children into the road."],
  ["squares-four", "Ration", "The receipt lists our full share, but we received only half the grain."],
  ["layout", "Anganwadi", "The centre’s roof leaks where the children sit during lessons."],
  ["chat-circle-dots", "Sanitation", "Waste collection stopped last week. Rubbish is blocking the lane."],
];
const serviceCards = services => Object.fromEntries(services.flatMap(([icon,title,text],index) => [
  [`icon${index+1}`,icon], [`title${index+1}`,title], [`text${index+1}`,text],
]));

const shortcuts = [
  { action: 'report', label: 'Register a complaint', icon: SquarePen },
  { action: 'track', label: 'Track a complaint', icon: FileSearch },
  { action: 'help', label: 'What can I report?', icon: ChatQuestion },
];

function TelegramReceipt({ session, reference, telegramLinked, copyLinked }) {
  const [linked,setLinked]=useState(telegramLinked);
  const [copy,setCopy]=useState(copyLinked);
  async function copyCommand(){
    try {
      const token=new URL(link).searchParams.get('start');
      if(!/^receipt_[a-z0-9_-]{32}$/i.test(token)) throw new Error();
      await navigator.clipboard.writeText('/link '+token);
      setNotice('Paste the command only in your private @PramaanBBot chat, then check the connection here.');
    } catch { setNotice('Clipboard unavailable. Allow copying or open the Telegram link again.'); }
  }
  const [copyLink,setCopyLink]=useState(false);
  const [notice,setNotice]=useState('');
  const [link, setLink] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  async function prepareLink(mode='primary') {
    setNotice('');
    setPending(true);
    setError('');
    try {
      const response = await fetch('/api/telegram/receipt-link', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ session, reference, mode }), signal: AbortSignal.timeout(15_000),
      });
      if (response.status === 403) {
        setError('Check your tracking number and PIN again to get a Telegram receipt.');
        return;
      }
      if (!response.ok) throw new Error();
      const { url,removed,linked:primary,secondary } = await response.json();
      if (mode==='status') {
        setLinked(primary);
        setCopy(secondary);
        if (copyLink ? secondary : primary) {
          setLink('');
          setNotice(copyLink?'Second chat connected for updates.':'Telegram connected for this complaint.');
        } else setNotice('Still waiting. Copy the link command and send it to @PramaanBBot.');
        return;
      }
      if (removed) {
        setCopy(false);
        setLink('');
        setNotice('Second chat removed. Your original chat is still linked.');
        return;
      }
      setCopyLink(mode==='copy');
      setLink(url);
    } catch {
      setError('The Telegram link didn’t load. Try again.');
    } finally {
      setPending(false);
    }
  }

  return <div className="ticket-actions">
    {link ? <>
      <a href={link} target="_blank" rel="noreferrer" className="secondary">Open Telegram <ExternalLink size={14} /></a>
      <p>{copyLink?'Switch to your second Telegram account, then tap Start. Keep this link private.':'Tap Start in the bot chat to receive your receipt and follow-ups.'}</p>
      <p>Only got a greeting? Copy this one-time command and send it privately to @PramaanBBot. Never send your PIN.</p>
      <button className="secondary" type="button" onClick={copyCommand}>Copy link command</button>
      <button className="secondary" type="button" disabled={pending} onClick={()=>prepareLink('status')}>Check connection</button>
    </> : <button type="button" disabled={pending} onClick={()=>prepareLink()}>{pending ? 'Preparing link…' : 'Get Telegram receipt'}</button>}
    {linked && /^\d{8}$/.test(reference) && <div className="mt-2">
      <p>{copy?'A second Telegram chat also gets updates.':'A second Telegram account can receive the complaint number and reminders. Only your original chat or web inbox can answer.'}</p>
      {copy || (copyLink && link)
        ? <button type="button" disabled={pending} onClick={()=>prepareLink('remove')}>{copy?'Remove second chat':'Cancel second chat link'}</button>
        : <button type="button" disabled={pending} onClick={()=>prepareLink('copy')}>Add a second Telegram chat</button>}
    </div>}
    {notice && <p role="status">{notice}</p>}
    {error && <p role="status">{error}</p>}
  </div>;
}

function Ticket({ ticket, receiptSession, session, language }) {
  const tr=translator(language);
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(ticket.id);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }
  return <div className="ticket">
    <div className="ticket-top"><strong>{ticket.id}</strong><button type="button" onClick={copy}><IconSwap active={copied} first={Copy} second={Check} size={15}/>{copied ? tr('Copied','कॉपी हो गया','نقل ہو گیا') : tr('Copy ID','नंबर कॉपी करें','نمبر نقل کریں')}</button></div>
    <div>{ticket.category} · {ticket.location}</div>
    <span>{ticket.desk}</span>
    {ticket.dueAt && <div>{tr('Estimated completion','अनुमानित तारीख','متوقع تاریخ')} · {new Date(ticket.dueAt).toLocaleDateString(tr('en-IN','hi-IN','ur-IN'),{dateStyle:'medium',timeZone:'Asia/Kolkata'})}</div>}
    <span className="ticket-status" data-status={ticket.status}>{ticket.status === 'Resolved' && <Check size={15} />}{ticket.status}</span>
    <StatusTracker language={language} status={ticket.status}/>
    <PriorityRequest ticket={ticket} session={session}/>
    {receiptSession && <TelegramReceipt session={receiptSession} reference={ticket.id} telegramLinked={ticket.telegramLinked} copyLinked={ticket.copyLinked} />}
  </div>;
}

function Conversation({ chatPage, openChat, channel = 'web', language, chooseLanguage, command, onTryCall, onMessaging, telegram, canSpeak = false, initialGreeting, telegramReceipts = false }) {
  const copy=residentCopy(language);
  const tr=translator(language);
  const t={...chatControls(language),...copy.controls};
  const [session,setSession] = useState(() => crypto.randomUUID());
  const [messages, setMessages] = useState(initialGreeting ? [{ role: 'assistant', text: initialGreeting }] : []);
  const [draft, setDraft] = useState('');
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(null);
  const mic = useDictation({ language, chooseLanguage, setDraft, controls:t });
  const dictating = mic.phase !== 'idle';
  const listening = mic.phase === 'listening';
  const [photoNotice, setPhotoNotice] = useState('');
  const [photoTurn,setPhotoTurn] = useState(null);
  const [photoPreview, setPhotoPreview] = useState('');
  const [scanning, setScanning] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const picker = useRef(null);
  const composer = useComposerReveal(channel === 'web' && !chatPage && !messages.length);
  const activeRequest = useRef(null);
  const transcript = useRef(null);
  const input = useRef(null);
  const handled = useRef(null);
  const requestsPin = Boolean(messages.findLast(item => item.role === 'assistant')?.requestPin);

  useEffect(() => {
    if (transcript.current) transcript.current.scrollTop = transcript.current.scrollHeight;
  }, [messages, pending, photoNotice, scanning, chatPage]);

  async function changePhoto(file) {
    if (activeRequest.current) return;
    if (file && (!['image/jpeg','image/png','image/webp'].includes(file.type) || !file.size || file.size>2097152)) {
      setPhotoNotice(t.limit);
      return;
    }
    const controller=new AbortController();
    activeRequest.current=controller;
    setScanning(true);
    setPhotoNotice('');
    try {
      const preview=file ? await new Promise((resolve,reject)=>{
        const reader=new FileReader();
        reader.onload=()=>resolve(reader.result);
        reader.onerror=reject;
        reader.readAsDataURL(file);
      }) : '';
      const response=await fetch('/api/chat/photo',{
        method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({session,requestId:crypto.randomUUID(),begin:!!file,language,photo:file?preview.split(',')[1]:null}),
        signal:AbortSignal.any([controller.signal,AbortSignal.timeout(30000)]),
      });
      const result=await response.json();
      if (!response.ok) {
        const error=typeof result==='string'?result:'Could not update this photo.';
        if (/private details/i.test(error)) setPhotoNotice(tr(error,'फ़ोटो में निजी जानकारी दिख रही है। उसे ढकें या दूसरी फ़ोटो चुनें।','تصویر میں ذاتی معلومات نظر آ رہی ہیں۔ انہیں چھپائیں یا دوسری تصویر چنیں۔'));
        else if (response.status===422) setPhotoNotice(tr(error,'फ़ोटो साफ़ नहीं है या पढ़ी नहीं जा सकी। अच्छी रोशनी में ली गई दूसरी फ़ोटो चुनें।','تصویر واضح نہیں یا پڑھی نہیں جا سکی۔ اچھی روشنی میں لی گئی دوسری تصویر چنیں۔'));
        else setPhotoNotice(tr(error,'फ़ोटो अपडेट नहीं हुई। शिकायत का मसौदा खोलकर फिर कोशिश करें।','تصویر تبدیل نہیں ہوئی۔ مسودہ کھول کر دوبارہ کوشش کریں۔'));
        return;
      }
      if (result.photo !== Boolean(file)) throw new Error('Attachment status unavailable');
      setUncertain(false);
      setPhotoPreview(preview);
      if (photoTurn) {
        setMessages(items=>items.map(item=>item.id===photoTurn?{...item,attachment:preview}:item));
        if (!file) setPhotoTurn(null);
      }
      setMessages(items=>items.map((item,i)=>i===items.length-1?{...item,photo:result.photo}:item));
    } catch {
      setUncertain(true);
      setPhotoNotice(tr('Could not confirm the upload. Remove the photo or choose it again before submitting.','फ़ोटो की पुष्टि नहीं हुई। भेजने से पहले फ़ोटो हटाएँ या दोबारा चुनें।','تصویر کی تصدیق نہیں ہوئی۔ بھیجنے سے پہلے تصویر ہٹائیں یا دوبارہ چنیں۔'));
    } finally {
      activeRequest.current=null;
      setScanning(false);
    }
  }

  useEffect(() => () => {
    activeRequest.current?.abort();
    if (canSpeak) window.speechSynthesis?.cancel();
  }, [canSpeak]);

  async function deliver(turn, retry = false) {
    if (activeRequest.current) return;
    const controller = new AbortController();
    activeRequest.current = controller;
    setPending(true);
    setFailed(null);
    const owner = photoTurn || (photoPreview && !turn.voicePin && (!turn.action || turn.action==='submit') ? turn.id : null);
    if (!retry) {
      if (owner===turn.id) setPhotoTurn(owner);
      setMessages(items => [...items, { role: 'user', id:turn.id, text:turn.display, attachment:owner===turn.id ? photoPreview : undefined }]);
    }
    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ session, requestId: turn.id, message: turn.message, action: turn.action, voicePin: turn.voicePin, language:turn.language }),
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]),
      });
      const data = await response.json();
      if (!response.ok) throw new Error();
      setPhotoNotice('');
      if (!data.photo) {
        if (owner && !data.followups && !data.telegramReceipt) {
          setMessages(items=>items.map(item=>item.id===owner?{...item,attachment:undefined}:item));
        }
        setPhotoPreview('');
        setPhotoTurn(null);
      }
      if (data.ticket && (data.followups || data.telegramReceipt)) remember(session);
      setMessages(items => [...items, { ...data, role: 'assistant' }]);
      if (canSpeak && window.speechSynthesis) {
        window.speechSynthesis.cancel();
        const voice = new SpeechSynthesisUtterance(data.text + (data.ticket ? ' Your reference is shown in the transcript.' : ''));
        voice.lang = /\p{Script=Devanagari}/u.test(data.text)?'hi-IN':/\p{Script=Arabic}/u.test(data.text)?'ur-IN':'en-IN';
        window.speechSynthesis.speak(voice);
      }
    } catch {
      if (!controller.signal.aborted) setFailed(turn);
    } finally {
      activeRequest.current = null;
      if (!controller.signal.aborted) setPending(false);
    }
  }

  function send(action = '', label = '', answer = '', chosen = language, opening = false) {
    if (mic.active.current || (!action && !answer && !draft.trim())) return;
    if (channel==='web'&&!chosen) {
      if (!chatPage) openChat();
      chooseLanguage(key=>send(action,chatControls(key)[action]||label,answer,key,true));
      return;
    }
    if (uncertain && action!=='cancel') return;
    if (action==='cancel') setUncertain(false);
    const message = action ? '' : answer || draft.trim();
    if ((!message && !action) || activeRequest.current || failed) return;
    const sendingPin = requestsPin && !action;
    if (sendingPin && !/^\d{8}$/.test(message)) return;
    if (!action || requestsPin) { setDraft(''); if (input.current) input.current.style.height = 'auto'; }
    if (channel==='web' && !chatPage && !opening) openChat();
    void deliver({
      id: crypto.randomUUID(), message: sendingPin ? '' : message, action,language:chosen,
      voicePin: sendingPin ? message : undefined, display: sendingPin ? tr('Tracking PIN entered','पिन दर्ज किया गया','پن درج ہو گیا') : label || message,
    });
  }

  useEffect(() => {
    if (command && handled.current !== command && !pending && !failed && !activeRequest.current) {
      handled.current = command;
      send(command.action, t[command.action]||command.label);
      input.current?.focus();
    }
  }, [command, pending, failed]);

  useEffect(() => {
    if (chatPage && !document.querySelector('dialog[open]')) input.current?.focus({preventScroll:true});
  }, [chatPage]);

  useEffect(() => {
    if (requestsPin && !pending && !failed) input.current?.focus({ preventScroll: true });
  }, [requestsPin, pending, failed]);

  function newChat() {
    chooseLanguage(null);
    setPhotoTurn(null);
    mic.cancel();
    if (photoPreview || uncertain || messages.at(-1)?.photo) void fetch('/api/chat/photo',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({session,requestId:crypto.randomUUID(),photo:null})}).catch(()=>{});
    setUncertain(false); setPhotoNotice(''); setPhotoPreview(''); setMessages([]); setDraft(''); setFailed(null); setSession(crypto.randomUUID()); input.current?.focus();
  }

  if (channel==='web' && !chatPage && messages.length) return <div className="shortcuts resume-chat">
    <button onClick={openChat}><MessagesSquare size={18}/>{copy.resume||'Resume conversation'}</button>
    <button disabled={pending||scanning} onClick={newChat}><SquarePen size={18}/>{t.newChat}</button>
  </div>;

  return <div className={`conversation conversation--${channel}`}>
    {chatPage && <div className="chat-heading">
      <h1><MessagesSquare size={20}/>{t.title}</h1>
      <button type="button" disabled={pending || scanning} onClick={newChat}><SquarePen size={16}/>{t.newChat}</button>
    </div>}
    <div className="chat-main">
      {chatPage && !messages.length && <div className="chat-welcome">
        <Mark size={44}/><h2>{t.welcome}</h2>
        <p>{t.prompt}</p>
      </div>}
      {(messages.length > 0 || pending) && <div className="transcript" ref={transcript} role="log" aria-label="Conversation">
        {messages.map((item, index) => <div key={index} className={`turn turn--${item.role}`}>
          {item.role === 'assistant' && <Mark size={28} />}
          <div className="bubble">
            {item.attachment && <figure className="sent-photo">
              <img src={item.attachment} alt={t.scanned}/>
              <figcaption>{t.scanned}
                {photoTurn===item.id && <button type="button" disabled={scanning||pending||!!failed} onClick={()=>changePhoto(null)}>{t.remove}</button>}
              </figcaption>
            </figure>}
            <div dir="auto">{item.text}</div>
            {item.ticket && <Ticket language={language} ticket={item.ticket} session={session} receiptSession={telegramReceipts && (item.telegramReceipt||item.followups) ? session : undefined} />}
            {item.ticket && (item.telegramReceipt||item.followups) && <CallbackNumber session={session} reference={item.ticket.id} language={language} saved={item.ticket.callbackSaved}/>}
            {item.choices?.length>0 && index===messages.length-1 && <div className="ticket-actions">
              {item.choices.map(choice=><button key={choice} type="button" disabled={pending||scanning||uncertain||!!failed} onClick={()=>send('', choice, choice)}>{choice}</button>)}
            </div>}
            {item.skip && index === messages.length - 1 && <div className="ticket-actions"><button disabled={pending || Boolean(failed)} onClick={() => send('', '', item.skip)}>{item.skip}</button></div>}
            {item.actions && index === messages.length - 1 && <>
              <div className="ticket-actions">
                <button disabled={pending || scanning || uncertain || Boolean(failed)} onClick={() => send('submit', t.submit)}>{t.submit}</button>
                <button disabled={pending || scanning || uncertain || Boolean(failed)} onClick={() => send('', t.edit, 'edit')}>{t.edit}</button>
                <button disabled={pending || scanning || Boolean(failed)} onClick={() => send('cancel', t.cancel)}>{t.cancel}</button>
              </div>
            </>}
          </div>
        </div>)}
        {pending && <div className="typing" role="status"><AgentThinking/>{t.thinking}</div>}
      </div>}
      {channel!=='web' && messages.length===1 && <div className="shortcuts">{['report','track'].map(action=><button key={action} disabled={pending} onClick={()=>send(action,t[action])}>{t[action]}</button>)}</div>}
      {failed && <div className="form-error" role="alert">{tr('The response didn’t arrive.','जवाब नहीं मिला।','جواب نہیں ملا۔')} <button onClick={() => deliver(failed, true)}>{tr('Retry message','फिर भेजें','دوبارہ بھیجیں')}</button></div>}
      <span className="sr-only" role="status">{dictating ? listening ? t.listening : t.finishing : mic.notice==='hint' ? t.mic : ''}</span>
      {mic.notice && mic.notice!=='hint' && <div className="form-error" role="status">{mic.notice}</div>}
      {/* Spectrum UI Prompt Composer with channel actions and a private PIN field. */}
      <form ref={composer} data-reveal-pending={channel === 'web' && !chatPage || undefined} className="composer" onSubmit={event => { event.preventDefault(); send(); }}>
        {channel==='web' && !requestsPin && <>
          <input hidden type="file" ref={picker} aria-label={copy.title?t.attach:"Complaint photo"} accept="image/jpeg,image/png,image/webp"
            onChange={event=>{const file=event.target.files?.[0];event.target.value='';if(file) void changePhoto(file)}}/>
          {((photoPreview&&!photoTurn)||scanning||photoNotice||uncertain)&&<div className="report-photo">
            <div>{photoPreview&&!photoTurn&&<img src={photoPreview} alt="Complaint attachment"/>}
              <span role="status">{scanning?t.scan:photoPreview&&!photoTurn?t.scanned:''}</span>
              {((photoPreview&&!photoTurn)||uncertain)&&<button type="button" disabled={scanning||pending} onClick={()=>changePhoto(null)}>{t.remove}</button>}
            </div>
            {photoNotice&&<small role="alert">{photoNotice}</small>}
          </div>}
        </>}
        <div className="composer-input">
          {requestsPin ? <input ref={input} type="password" name="tracking-pin" aria-label="Tracking PIN"
            placeholder={language==='ur'?'آٹھ ہندسوں کا پن لکھیں':copy.title?'आठ अंकों का पिन लिखें':'Enter your eight-digit PIN'} autoComplete="off" inputMode="numeric" maxLength={8} value={draft}
            onChange={event => setDraft(event.target.value.replace(/\D/g, ''))} /> : <textarea
            ref={input} dir="auto" lang={language} rows={channel === 'web' && !chatPage ? 2 : 1} maxLength={1500} readOnly={dictating} value={mic.preview ? appendSpeech(draft, mic.preview) : draft}
            aria-label={copy.title?t.reply:"Your message"}
            placeholder={channel === 'web' && !chatPage ? t.prompt : t.reply}
            onChange={event => {
              setDraft(event.target.value);
              event.target.style.height = 'auto';
              event.target.style.height = Math.min(event.target.scrollHeight,132)+'px';
            }}
            onKeyDown={event => {
              if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                event.preventDefault();
                send();
              }
            }}
          />}
        </div>
        <div className="composer-buttons">
          {channel === 'web' && <>
            {!requestsPin&&<button type="button" className="attach-button" disabled={scanning||pending||!!failed} title={t.limit}
              aria-label={photoPreview?t.replace:t.attach} onClick={()=>language?picker.current.click():chooseLanguage(()=>picker.current.click())}>
              <ImageAdd size={20}/><span>{photoPreview?t.replace:t.attach}</span>
            </button>}
            <button className="call-button" aria-label={t.call} type="button" onClick={onTryCall}><Phone size={18}/>{t.call}</button>
            <button className="message-button" aria-label={telegram?'Telegram':tr('Messaging','संदेश','پیغامات')} type="button" onClick={onMessaging}>{telegram ? <TelegramIcon/> : <MessagesSquare size={17}/>}{telegram ? 'Telegram' : tr('Messaging','संदेश','پیغامات')}</button>
            {!requestsPin && <button className="mic-button" type="button" disabled={pending || scanning || !!failed || mic.phase==='finishing'}
              aria-pressed={listening} aria-busy={mic.phase==='finishing'} aria-label={t.mic} {...mic.hold}>
              <Mic size={21}/>
              <span className="mic-hint" data-prompt={mic.notice==='hint'} aria-hidden="true">{listening ? t.listening : mic.phase==='finishing' ? t.finishing : t.mic}</span>
            </button>}
          </>}
          {canSpeak && <button className="call-button" type="button" onClick={mic.toggle} aria-pressed={listening}><Mic size={16} /> {listening ? 'Stop listening' : 'Use microphone'}</button>}
          <button className="send-button" aria-label={t.send} type="submit"
            disabled={dictating || !draft.trim() || (requestsPin && draft.length !== 8) || pending || scanning || uncertain || Boolean(failed)}><ArrowUp size={22} strokeWidth={2} /></button>
        </div>
      </form>
    </div>
    {channel === 'web' && !messages.length && <div className="shortcuts" aria-label="Suggested actions">
      {shortcuts.map(({action,label,icon:Icon},index)=><button key={action} style={{'--order':index}} disabled={pending || Boolean(failed)} onClick={()=>{send(action,t[action]||label); input.current?.focus({preventScroll:true});}}>
        <Icon size={18}/>{t[action]||label}
      </button>)}
    </div>}
  </div>;
}

const helplineNumber = '+91 79658 60687';

function HelplineLink({ language }) {
  const tr = translator(language);
  return <a className="helpline-link" href={'tel:' + helplineNumber.replaceAll(' ', '')}>
    <Phone size={16} aria-hidden="true"/>
    <span>{tr('Call Pramaan', 'प्रमाण हेल्पलाइन', 'پرمان ہیلپ لائن')}</span>
    <bdi dir="ltr">{helplineNumber}</bdi>
  </a>;
}

function ModeDialog({ mode, dismiss, config, onWebTask, language }) {
  const tr=translator(language);
  const t=chatControls(language);
  const dialog = useRef(null);
  const [active, setActive] = useState(false);
  const [closing, setClosing] = useState(false);
  const [callActive, setCallActive] = useState(false);
  const [previewLanguage,setPreviewLanguage]=useState('');
  function speakPreview(text,code) {
    if (call && window.speechSynthesis) {
      window.speechSynthesis.cancel();
      const utterance=new SpeechSynthesisUtterance(text);
      utterance.lang=speechLocale(code);
      window.speechSynthesis.speak(utterance);
    }
  }
  const call = mode === 'call';
  const agentChat = mode === 'agent';
  const liveCall = call && config.voiceAgent;
  const embed = call && !liveCall ? config.voice : agentChat ? config.chat : null;
  useEffect(() => {
    dialog.current.showModal();
  }, []);
  return <dialog ref={dialog} className="mode-dialog" data-closing={closing || undefined}
    onCancel={event => { event.preventDefault(); if (!callActive) setClosing(true); }}
    onClick={event => { if (!callActive && event.target === dialog.current) setClosing(true); }}
    onAnimationEnd={event => {
      if (closing && event.target === dialog.current && event.animationName === 'dialog-out') {
        dialog.current.close();
        dismiss();
      }
    }} aria-labelledby="channel-title">
    <div className="dialog-content">
      <button className="close-button" type="button" disabled={callActive} onClick={() => setClosing(true)} aria-label="Close"><X size={20} /></button>
      {!liveCall && <div className={`channel-icon ${call ? 'voice-icon' : 'message-icon'}`}>{call ? <Phone size={22} /> : <MessagesSquare size={22} />}</div>}
      <h2 id="channel-title" className={liveCall ? "text-center" : undefined}>{call ? t.call : agentChat ? tr('Chat with Pramaan','प्रमाण से बात करें','پرمان سے بات کریں') : tr('Message Pramaan','प्रमाण को संदेश भेजें','پرمان کو پیغام بھیجیں')}</h2>
      {call && !callActive && <div className="phone-option">
        <HelplineLink language={language}/>
        <p>{tr('Dial from a keypad phone or smartphone. You can also use the browser option below.', 'कीपैड फ़ोन या स्मार्टफ़ोन से डायल करें। नीचे ब्राउज़र से भी बात कर सकते हैं।', 'کی پیڈ فون یا اسمارٹ فون سے ڈائل کریں۔ نیچے براؤزر سے بھی بات کر سکتے ہیں۔')}</p>
      </div>}
      {!liveCall && <p>{call ? (embed ? 'Speak with the Sarvam agent in your browser.' : tr('Try a simulated call in your browser. You can speak or type during the demo.','ब्राउज़र में कॉल का उदाहरण आज़माएँ। आप बोल या लिख सकते हैं।','براؤزر میں کال کا نمونہ آزمائیں۔ آپ بول یا لکھ سکتے ہیں۔')) : agentChat ? 'Chat with the connected Sarvam agent.' : tr('Report an issue or check a complaint reference from your messaging app.','अपने मैसेजिंग ऐप से शिकायत दर्ज करें या उसकी स्थिति जानें।','اپنی ایپ سے شکایت درج کریں یا اس کا حال جانیں۔')}</p>}
      {liveCall && <SarvamCall language={language} config={config.voiceAgent} onActiveChange={setCallActive} />}
      {embed && <iframe src={embed} title={call ? 'Sarvam voice agent' : 'Sarvam chat agent'} allow={call ? 'microphone; autoplay' : undefined} referrerPolicy="no-referrer" />}
      {call && (liveCall || embed) && <div className="call-handoff">
        <p>{config.telegramReceipts
          ? tr('Verify your tracking number and PIN in web chat to add a callback number or get a Telegram receipt.','फ़ोन नंबर जोड़ने या टेलीग्राम पर रसीद पाने के लिए चैट में शिकायत नंबर और पिन की पुष्टि करें।','فون نمبر شامل کرنے یا ٹیلیگرام رسید کے لیے چیٹ میں نمبر اور پن کی تصدیق کریں۔')
          : tr('Use web chat to register a complaint or check its status.','चैट में शिकायत दर्ज करें या स्थिति देखें।','چیٹ میں شکایت درج کریں یا حال دیکھیں۔')}</p>
        <div className="handoff-actions">
          <button className="secondary" disabled={callActive} onClick={() => onWebTask(shortcuts[0])}><ClipboardList size={15} /> {t.report}</button>
          <button className="secondary" disabled={callActive} onClick={() => onWebTask(shortcuts[1])}><MapPin size={15} /> {t.track}</button>
        </div>
      </div>}
      {call && !embed && !liveCall && !active && <button className="primary" onClick={() => {
        setPreviewLanguage('');
        speakPreview(voiceGreeting,'hi');
        setActive(true);
      }}><Phone size={16} /> {tr('Start simulation','उदाहरण शुरू करें','نمونہ شروع کریں')}</button>}
      {!call && !agentChat && <div className="messaging-links">
        {config.telegram && <div className="telegram-guide">
          <h3>{tr('In Telegram','टेलीग्राम पर','ٹیلیگرام پر')}</h3>
          <ul>
            <li>{tr('Open Pramaan, tap Start and choose your language.','प्रमाण खोलें, Start दबाएँ और अपनी भाषा चुनें।','پرمان کھولیں، Start دبائیں اور زبان چنیں۔')}</li>
            <li>{tr('Use /report to file a complaint or /track to look up a reference.','शिकायत लिखने के लिए /report और स्थिति देखने के लिए /track भेजें।','شکایت کے لیے /report اور صورت حال کے لیے /track بھیجیں۔')}</li>
            <li>{tr('For automatic phone receipts, send /connectphone and share your own calling number once.','फ़ोन की रसीदें अपने आप पाने के लिए /connectphone भेजें और अपना कॉल वाला नंबर एक बार साझा करें।','فون کی رسیدیں خود بخود پانے کے لیے /connectphone بھیجیں اور اپنا کال والا نمبر ایک بار شیئر کریں۔')}</li>
            {config.telegramVoiceNotes && <li>{tr('Choose हिंदी, English or اردو before recording a voice note of up to 30 seconds. Check what Pramaan heard and use /edit to correct it.','भाषा चुनकर 30 सेकंड तक का वॉइस नोट भेजें। सुनी हुई बात जाँचें और सुधार के लिए /edit भेजें।','زبان چن کر 30 سیکنڈ تک کا صوتی پیغام بھیجیں۔ تصحیح کے لیے /edit بھیجیں۔')}</li>}
          </ul>
        </div>}
        {config.telegram && <a className="primary" href={config.telegram} target="_blank" rel="noreferrer">{tr('Open Telegram','टेलीग्राम खोलें','ٹیلیگرام کھولیں')} <ExternalLink size={16} /></a>}
        {config.whatsapp && <a className="primary" href={config.whatsapp} target="_blank" rel="noreferrer">Open WhatsApp <ExternalLink size={16} /></a>}
        {!config.telegram && !config.whatsapp && !active && <>
          <p className="channel-note">{tr('Live messaging isn’t connected yet. You can preview the chat flow here.','अभी मैसेजिंग जुड़ी नहीं है। नीचे बातचीत का उदाहरण देख सकते हैं।','پیغام رسانی ابھی دستیاب نہیں۔ یہاں نمونہ دیکھیں۔')}</p>
          <button className="primary" onClick={() => setActive(true)}><MessagesSquare size={16} /> {tr('Open messaging preview','बातचीत का उदाहरण देखें','گفتگو کا نمونہ دیکھیں')}</button>
        </>}
      </div>}
      {active && <>
        <div className="preview-caption"><span>{call ? 'Simulated call' : 'Messaging preview'}</span>
          {call && <button type="button" onClick={() => setActive(false)}><PhoneOff size={15} /> End call</button>}
        </div>
        {!previewLanguage ? <>
          <p>{voiceGreeting}<br/>Which language would you prefer?</p>
          <div className="language-grid">{languages.map(([code,name])=>
            <button key={code} type="button" lang={code} onClick={()=>{
              setPreviewLanguage(code);
              speakPreview(serviceQuestion(code),code);
            }}>{name}</button>)}</div>
        </> : <Conversation channel={call ? 'call' : 'messaging'} canSpeak={call} language={previewLanguage}
          initialGreeting={serviceQuestion(previewLanguage)} />}
      </>}
    </div>
  </dialog>;
}

export default function Pramaan() {
  const router=useRouter();
  const chatPage=usePathname()==='/chat';
  function openChat() { setMenu(false); router.push('/chat'); }
  const [menu,setMenu] = useState(false);
  const [mode, setMode] = useState('');
  const [command, setCommand] = useState(null);
  const [config, setConfig] = useState({});
  const webChat = useRef(null);
  const [language,setLanguage]=useState('');
  const copy=residentCopy(language);
  const t={...chatControls(language),...copy.controls};
  const services=englishServices.map(([icon,title,text],index)=>[icon,...(copy.examples?.[index]||[title,text])]);
  const dialog=useRef(null),waiting=useRef(null);
  const [ready,setReady]=useState(false);
  useEffect(()=>{
    try {
      const saved=localStorage.getItem('pramaan.language');
      if(validLanguage(saved)) setLanguage(saved);
    } catch {}
    setReady(true);
  },[]);
  useEffect(()=>{
    const root=document.documentElement;
    const previous=root.lang;
    root.lang=language||'en';
    return ()=>{root.lang=previous};
  },[language]);
  useEffect(()=>{
    if(ready && chatPage && !language && !dialog.current.open) dialog.current.showModal();
  },[chatPage, language, ready]);
  function chooseLanguage(next){
    if(next===null && language) return;
    waiting.current=next;
    if (!dialog.current.open) dialog.current.showModal();
  }
  function selected(key){
    setLanguage(key);
    try { localStorage.setItem('pramaan.language',key); } catch {}
    const next=waiting.current;
    waiting.current=null;
    dialog.current.close();
    next?.(key);
  }
  useEffect(() => {
    let current = true;
    if (window.location.hash === '#try-call') setMode('call');
    fetch('/api/config').then(response => response.ok ? response.json() : {}).then(settings => {
      if (!current) return;
      setConfig(settings);
    }).catch(() => {});
    return () => { current = false; };
  }, []);
  useEffect(()=>{
    if (ready && window.location.hash === '#track-complaint') setCommand(shortcuts[1]);
  }, [ready]);

  function startWebTask({ action, label }) {
    setMode('');
    setCommand({ action, label });
    webChat.current?.scrollIntoView({ block: 'center' });
  }

  return <div className={chatPage?'resident chat-page':'resident'} id="top" lang={language||"en"} dir={language==="ur"?"rtl":"ltr"}>
    <header className="site-header">
      <div className="header-content content">
        <Brand/>
        {chatPage ? <button className="voice-languages" aria-haspopup="dialog" onClick={()=>chooseLanguage()}>
          <Languages size={17}/>{languages.find(([key])=>key===language)?.[1]||'Language'}<ChevronDown size={14}/>
        </button> : <nav id="main-navigation" aria-label="Main navigation" data-open={menu}>
          <a href="#services" onClick={()=>setMenu(false)}>{copy.services||'Services'}</a>
          <a href="#how-it-works" onClick={()=>setMenu(false)}>{copy.how||'How it works'}</a>
          <a href="#faq" onClick={()=>setMenu(false)}>{copy.faq||'FAQs'}</a>
          <a href="/evals">{copy.evals||'Evals'}</a>
          <a href="/staff" className="staff-link"><UserLock size={17}/> {copy.staff||'Officer login'}</a>
        </nav>}
        <ThemeToggle/>
        {!chatPage && <button className="menu-toggle" aria-controls="main-navigation" aria-expanded={menu} aria-label={menu?'Close navigation':'Open navigation'} onClick={()=>setMenu(!menu)}><IconSwap first={Menu} second={X} active={menu} size={23}/></button>}
      </div>
    </header>
    {!chatPage && <Inbox/>}
    <LanguagePicker dialog={dialog} value={language} choose={selected} reset={()=>{waiting.current=null}}/>
    <main>
      <section className={chatPage?'chat-room':'hero'} aria-labelledby={chatPage?undefined:'hero-title'}>
        {!chatPage && <div className="city" aria-hidden="true"/>}
        <div className="hero-inner content">
          {!chatPage && <div className="hero-copy">
            <button className="voice-languages" aria-haspopup="dialog" onClick={()=>chooseLanguage()}>
              <Languages size={17}/> {copy.badge||'7 UP languages'} <span><b>{languages.find(([key])=>key===language)?.[1]||'Choose language'}</b><ChevronDown size={14}/></span>
            </button>
            <h1 id="hero-title">{copy.title||'Report a'} <em>{copy.accent||'civic issue'}</em></h1>
            <p className="hero-description">{copy.intro||'Tell us what’s wrong in Kanpur Nagar, or check a complaint you’ve already filed.'}</p>
            <HelplineLink language={language}/>
          </div>}
          <div className="hero-chat" id="track-complaint" ref={webChat}>
            <Conversation chatPage={chatPage} openChat={openChat} language={language||undefined} chooseLanguage={chooseLanguage} command={command} onTryCall={()=>setMode('call')} onMessaging={()=>setMode('messaging')} telegram={config.telegram} telegramReceipts={config.telegramReceipts}/>
            {!chatPage && config.chat && <button className="inline-link" onClick={()=>setMode('agent')}>{copy.live||'Open live chat'} <ExternalLink size={14}/></button>}
          </div>
        </div>
      </section>
      {!chatPage && <><HowItWorks copy={copy} language={language} onMessage={()=>setMode('messaging')} onCall={()=>setMode('call')} onTrack={()=>startWebTask(shortcuts[1])}/>
      <section id="services" className="services" aria-label="Types of civic complaints">
        {/* Keep every example available in reading order, including those outside the moving frame. */}
        <div className="sr-only services-list">
          <h2>{t.help}</h2>
          <ul>{services.map(([,title,text]) => <li key={title}><strong>{title}</strong> {text}</li>)}</ul>
        </div>
        <div className="services-motion" aria-hidden="true">
        <OrbitalCards
          eyebrow={copy.region||"KANPUR NAGAR SERVICES"} headline={t.help}
          background="var(--card)" card="var(--popover)" ink="var(--foreground)"
          style={{marginInline:'auto','--orbital-cards-muted':'var(--subtext)','--orbital-cards-line':'var(--border)'}}
          headlineFont={{fontFamily:'Inter Variable',fontWeight:650,fontSize:40,letterSpacing:-1.7}}
          eyebrowFont={{fontFamily:'JetBrains Mono Variable',fontWeight:500,fontSize:12,letterSpacing:1}}
          titleFont={{fontFamily:'Inter Variable',fontWeight:600,fontSize:18,letterSpacing:-.45}}
          textFont={{fontFamily:'Inter Variable',fontWeight:400,fontSize:15,letterSpacing:-.1}}
          cardCount={services.length} {...serviceCards(services)}
        />
        </div>
      </section>
      <Questions copy={copy} onHelp={()=>startWebTask(shortcuts[2])} onMessage={()=>setMode('messaging')}/>

      </>}
    </main>
    {!chatPage && <footer className="site-footer"><div className="content">
      <div><Brand/><p>{copy.footer||'Civic assistant prototype for Kanpur Nagar'}</p></div>
      <nav aria-label="Footer"><a href="#top">{t.report}</a><a href="#how-it-works">{copy.how||'How it works'}</a><a href="#faq">{copy.faq||'FAQs'}</a>
        <a href="/evals">{copy.evals||'Evals'}</a><a href="/staff">{copy.staff||'Officer login'} <ArrowUpRight size={14}/></a></nav>
    </div></footer>}
    {mode && <ModeDialog language={language} mode={mode} dismiss={()=>setMode('')} config={config} onWebTask={startWebTask}/>}
  </div>;
}

