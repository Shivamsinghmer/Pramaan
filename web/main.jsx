'use client';

import { useComposerReveal } from './use-composer-reveal';
import { useEffect, useRef, useState } from 'react';
import {
  ArrowUp, ArrowUpRight, AudioLines, Check, CircleHelp, ClipboardList, ExternalLink, MapPin,
  Menu, MessagesSquare, Mic, Sparkles, Phone, PhoneOff, Search, ShieldCheck, X, SquarePen, RotateCcw,
} from 'lucide-react';
import { Brand, Mark, Questions, HowItWorks, Spinner, StatusTracker, TelegramIcon } from './portal-ui';
import SarvamCall from './sarvam-call';
import Inbox, { remember, PriorityRequest } from './inbox';

const shortcuts = [
  { action: 'report', label: 'Register a complaint', icon: SquarePen },
  { action: 'track', label: 'Track a complaint', icon: Search },
  { action: 'help', label: 'What can I report?', icon: CircleHelp },
];

function TelegramReceipt({ session, reference }) {
  const [link, setLink] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  async function prepareLink() {
    setPending(true);
    setError('');
    try {
      const response = await fetch('/api/telegram/receipt-link', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ session, reference }), signal: AbortSignal.timeout(15_000),
      });
      if (response.status === 403) {
        setError('Check your tracking number and PIN again to get a Telegram receipt.');
        return;
      }
      if (!response.ok) throw new Error();
      const { url } = await response.json();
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
      <p>Tap Start in the bot chat to receive your receipt and follow-ups.</p>
    </> : <button type="button" disabled={pending} onClick={prepareLink}>{pending ? 'Preparing link…' : 'Get Telegram receipt'}</button>}
    {error && <p role="status">{error}</p>}
  </div>;
}

function Ticket({ ticket, receiptSession, session }) {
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
    <div className="ticket-top"><strong>{ticket.id}</strong><button type="button" onClick={copy}>{copied ? 'Copied' : 'Copy ID'}</button></div>
    <div>{ticket.category} · {ticket.location}</div>
    <span>{ticket.desk}</span>
    {ticket.dueAt && <div>Estimated completion · {new Date(ticket.dueAt).toLocaleDateString('en-IN',{dateStyle:'medium',timeZone:'Asia/Kolkata'})}</div>}
    <span className="ticket-status" data-status={ticket.status}>{ticket.status === 'Resolved' && <Check size={15} />}{ticket.status}</span>
    <StatusTracker status={ticket.status}/>
    <PriorityRequest ticket={ticket} session={session}/>
    {receiptSession && <TelegramReceipt session={receiptSession} reference={ticket.id} />}
  </div>;
}

function Conversation({ channel = 'web', command, onTryCall, onMessaging, telegram, canSpeak = false, initialGreeting, telegramReceipts = false }) {
  const [session,setSession] = useState(() => crypto.randomUUID());
  const [messages, setMessages] = useState(initialGreeting ? [{ role: 'assistant', text: initialGreeting }] : []);
  const [draft, setDraft] = useState('');
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(null);
  const [listening, setListening] = useState(false);
  const [speechNotice, setSpeechNotice] = useState('');
  const composer = useComposerReveal(channel === 'web');
  const activeRequest = useRef(null);
  const transcript = useRef(null);
  const input = useRef(null);
  const speech = useRef(null);
  const handled = useRef(null);
  const requestsPin = Boolean(messages.findLast(item => item.role === 'assistant')?.requestPin);

  useEffect(() => {
    if (transcript.current) transcript.current.scrollTop = transcript.current.scrollHeight;
  }, [messages, pending]);

  useEffect(() => () => {
    activeRequest.current?.abort();
    speech.current?.abort();
    if (canSpeak) window.speechSynthesis?.cancel();
  }, [canSpeak]);

  async function deliver(turn, retry = false) {
    if (activeRequest.current) return;
    const controller = new AbortController();
    activeRequest.current = controller;
    setPending(true);
    setFailed(null);
    if (!retry) setMessages(items => [...items, { role: 'user', text: turn.display }]);
    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ session, requestId: turn.id, message: turn.message, action: turn.action, voicePin: turn.voicePin }),
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]),
      });
      const data = await response.json();
      if (!response.ok) throw new Error();
      if (data.ticket && (data.followups || data.telegramReceipt)) remember(session);
      setMessages(items => [...items, { ...data, role: 'assistant' }]);
      if (canSpeak && window.speechSynthesis) {
        window.speechSynthesis.cancel();
        const voice = new SpeechSynthesisUtterance(data.text + (data.ticket ? ' Your reference is shown in the transcript.' : ''));
        voice.lang = 'en-IN';
        window.speechSynthesis.speak(voice);
      }
    } catch {
      if (!controller.signal.aborted) setFailed(turn);
    } finally {
      activeRequest.current = null;
      if (!controller.signal.aborted) setPending(false);
    }
  }

  function send(action = '', label = '') {
    const message = action ? '' : draft.trim();
    if ((!message && !action) || activeRequest.current || failed) return;
    const sendingPin = requestsPin && !action;
    if (sendingPin && !/^\d{8}$/.test(message)) return;
    if (!action || requestsPin) { setDraft(''); if (input.current) input.current.style.height = 'auto'; }
    void deliver({
      id: crypto.randomUUID(), message: sendingPin ? '' : message, action,
      voicePin: sendingPin ? message : undefined, display: sendingPin ? 'Tracking PIN entered' : label || message,
    });
  }

  useEffect(() => {
    if (command && handled.current !== command && !pending && !failed && !activeRequest.current) {
      handled.current = command;
      send(command.action, command.label);
      input.current?.focus();
    }
  }, [command, pending, failed]);

  useEffect(() => {
    if (requestsPin && !pending && !failed) input.current?.focus({ preventScroll: true });
  }, [requestsPin, pending, failed]);

  function toggleMic() {
    if (listening) {
      speech.current?.stop();
      return;
    }
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Recognition) {
      setSpeechNotice('Speech input is unavailable in this browser. You can type your reply below.');
      return;
    }
    window.speechSynthesis?.cancel();
    const recognition = new Recognition();
    speech.current = recognition;
    recognition.lang = 'en-IN';
    recognition.onresult = event => {
      setDraft(event.results[0][0].transcript.slice(0, 1500));
      input.current.focus();
    };
    recognition.onerror = () => setSpeechNotice('The microphone couldn’t capture your reply. Try again or type below.');
    recognition.onend = () => setListening(false);
    try {
      recognition.start();
      setSpeechNotice('');
      setListening(true);
    } catch {
      setSpeechNotice('The microphone couldn’t start. You can type your reply below.');
    }
  }

  return <div className={`conversation conversation--${channel}`}>
    {channel === 'web' && messages.length > 0 && <div className="chat-heading">
      <span><Mark size={26}/>Pramaan assistant</span>
      <button type="button" disabled={pending} onClick={() => {setMessages([]); setDraft(''); setFailed(null); setSpeechNotice(''); setSession(crypto.randomUUID()); input.current?.focus();}}><RotateCcw size={14}/>New chat</button>
    </div>}
    <div className="chat-main">
      {(messages.length > 0 || pending) && <div className="transcript" ref={transcript} role="log" aria-label="Conversation">
        {messages.map((item, index) => <div key={index} className={`turn turn--${item.role}`}>
          {item.role === 'assistant' && <Mark size={28} />}
          <div className="bubble">
            <div>{item.text}</div>
            {item.ticket && <Ticket ticket={item.ticket} session={session} receiptSession={telegramReceipts && item.telegramReceipt ? session : undefined} />}
            {item.actions && index === messages.length - 1 && <div className="ticket-actions">
              <button disabled={pending || Boolean(failed)} onClick={() => send('submit', 'Submit complaint')}>Submit complaint</button>
              <button disabled={pending || Boolean(failed)} onClick={() => send('cancel', 'Cancel')}>Cancel</button>
            </div>}
          </div>
        </div>)}
        {pending && <div className="typing" role="status"><Spinner/>Pramaan is responding…</div>}
      </div>}
      {failed && <div className="form-error" role="alert">The response didn’t arrive. <button onClick={() => deliver(failed, true)}>Retry message</button></div>}
      {speechNotice && <div className="form-error" role="status">{speechNotice}</div>}
      {/* Spectrum UI Prompt Composer with channel actions and a private PIN field. */}
      <form ref={composer} data-reveal-pending={channel === 'web' || undefined} className="composer" onSubmit={event => { event.preventDefault(); send(); }}>
        <div className="composer-input">
          {requestsPin ? <input ref={input} type="password" name="tracking-pin" aria-label="Tracking PIN"
            placeholder="Enter your eight-digit PIN" autoComplete="off" inputMode="numeric" maxLength={8} value={draft}
            onChange={event => setDraft(event.target.value.replace(/\D/g, ''))} /> : <textarea
            ref={input} rows={channel === 'web' ? 2 : 1} maxLength={1500} value={draft}
            aria-label="Your message"
            placeholder={channel === 'web' ? 'Describe your issue or ask for an update…' : 'Type your reply…'}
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
            <button className="call-button" type="button" onClick={onTryCall}><AudioLines size={17} strokeWidth={2.3}/>Try a call</button>
            <button className="message-button" type="button" onClick={onMessaging}>{telegram ? <TelegramIcon/> : <MessagesSquare size={17}/>}{telegram ? 'Telegram' : 'Messaging'}</button>
            {!requestsPin && <button className="mic-button" type="button" aria-pressed={listening} title={listening?'Stop dictation':'Dictate a message'} aria-label={listening?'Stop dictation':'Dictate a message'} onClick={toggleMic}><Mic size={21}/></button>}
          </>}
          {canSpeak && <button className="call-button" type="button" onClick={toggleMic} aria-pressed={listening}><Mic size={16} /> {listening ? 'Stop listening' : 'Use microphone'}</button>}
          <button className="send-button" aria-label="Send message" type="submit"
            disabled={!draft.trim() || (requestsPin && draft.length !== 8) || pending || Boolean(failed)}><ArrowUp size={22} strokeWidth={2.2} /></button>
        </div>
      </form>
    </div>
    {channel === 'web' && !messages.length && <div className="shortcuts" aria-label="Suggested actions">
      {shortcuts.map(({action,label,icon:Icon})=><button key={action} disabled={pending || Boolean(failed)} onClick={()=>{send(action,label); input.current?.focus({preventScroll:true});}}>
        <Icon size={16.5}/>{label}
      </button>)}
    </div>}
  </div>;
}

function ModeDialog({ mode, dismiss, config, onWebTask }) {
  const dialog = useRef(null);
  const [active, setActive] = useState(false);
  const [closing, setClosing] = useState(false);
  const [callActive, setCallActive] = useState(false);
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
      <h2 id="channel-title" className={liveCall ? "text-center" : undefined}>{call ? 'Try a call' : agentChat ? 'Chat with Pramaan' : 'Message Pramaan'}</h2>
      {!liveCall && <p>{call ? (embed ? 'Speak with the Sarvam agent in your browser.' : 'Try a simulated call in your browser. You can speak or type during the demo.') : agentChat ? 'Chat with the connected Sarvam agent.' : 'Report an issue or check a complaint reference from your messaging app.'}</p>}
      {liveCall && <SarvamCall config={config.voiceAgent} onActiveChange={setCallActive} />}
      {embed && <iframe src={embed} title={call ? 'Sarvam voice agent' : 'Sarvam chat agent'} allow={call ? 'microphone; autoplay' : undefined} referrerPolicy="no-referrer" />}
      {call && (liveCall || embed) && <div className="call-handoff">
        <p>{config.telegramReceipts
          ? 'Use your tracking number and PIN in web chat to check your complaint or get a Telegram receipt.'
          : 'Use web chat to register a complaint or check its status.'}</p>
        <div className="handoff-actions">
          <button className="secondary" disabled={callActive} onClick={() => onWebTask(shortcuts[0])}><ClipboardList size={15} /> Register in web chat</button>
          <button className="secondary" disabled={callActive} onClick={() => onWebTask(shortcuts[1])}><MapPin size={15} /> Track in web chat</button>
        </div>
      </div>}
      {call && !embed && !liveCall && !active && <button className="primary" onClick={() => {
        const greeting = 'Hello, this is Pramaan. How can I help you today?';
        if (window.speechSynthesis) {
          const voice = new SpeechSynthesisUtterance(greeting);
          voice.lang = 'en-IN';
          window.speechSynthesis.speak(voice);
        }
        setActive(true);
      }}><Phone size={16} /> Start simulation</button>}
      {!call && !agentChat && <div className="messaging-links">
        {config.telegram && <div className="telegram-guide">
          <h3>In Telegram</h3>
          <ul>
            <li>Open Pramaan and tap <strong>Start</strong>.</li>
            <li>Use <code>/report</code> to file a complaint or <code>/track</code> to look up a reference.</li>
            {config.telegramVoiceNotes && <li>Hold the microphone button to record a Hindi or English voice note of up to 30 seconds. Review and confirm a report before submitting it.</li>}
          </ul>
        </div>}
        {config.telegram && <a className="primary" href={config.telegram} target="_blank" rel="noreferrer">Open Telegram <ExternalLink size={16} /></a>}
        {config.whatsapp && <a className="primary" href={config.whatsapp} target="_blank" rel="noreferrer">Open WhatsApp <ExternalLink size={16} /></a>}
        {!config.telegram && !config.whatsapp && !active && <>
          <p className="channel-note">Live messaging isn’t connected yet. You can preview the chat flow here.</p>
          <button className="primary" onClick={() => setActive(true)}><MessagesSquare size={16} /> Open messaging preview</button>
        </>}
      </div>}
      {active && <>
        <div className="preview-caption"><span>{call ? 'Simulated call' : 'Messaging preview'}</span>
          {call && <button type="button" onClick={() => setActive(false)}><PhoneOff size={15} /> End call</button>}
        </div>
        <Conversation channel={call ? 'call' : 'messaging'} canSpeak={call}
          initialGreeting={call ? 'Hello, this is Pramaan. How can I help you today?' : 'Hi, I’m Pramaan. Tell me what happened or send a complaint reference to track it.'} />
      </>}
    </div>
  </dialog>;
}

export default function Pramaan() {
  const [menu,setMenu] = useState(false);
  const [mode, setMode] = useState('');
  const [command, setCommand] = useState(null);
  const [config, setConfig] = useState({});
  const webChat = useRef(null);
  useEffect(() => {
    fetch('/api/config').then(response => response.ok ? response.json() : {}).then(setConfig).catch(() => {});
    if (window.location.hash === '#track-complaint') setCommand(shortcuts[1]);
  }, []);

  function startWebTask({ action, label }) {
    setMode('');
    setCommand({ action, label });
    webChat.current?.scrollIntoView({ block: 'center' });
  }

  return <div className="resident" id="top">
    <header className="site-header">
      <div className="header-content content">
        <Brand/>
        <nav id="main-navigation" aria-label="Main navigation" data-open={menu}>
          <a href="#how-it-works" onClick={()=>setMenu(false)}>How it works</a>
          <a href="#faq" onClick={()=>setMenu(false)}>FAQs</a>
          <a href="/staff" className="staff-link">Officer login <ArrowUpRight size={16}/></a>
        </nav>
        <button className="menu-toggle" aria-controls="main-navigation" aria-expanded={menu} aria-label={menu?'Close navigation':'Open navigation'} onClick={()=>setMenu(!menu)}>{menu?<X/>:<Menu/>}</button>
      </div>
    </header>
    <Inbox/>
    <main>
      <section className="hero" aria-labelledby="hero-title">
        <div className="city" aria-hidden="true"/>
        <div className="hero-inner content">
          <div className="hero-copy">
            <p className="assistant-badge"><Sparkles size={15} aria-hidden="true"/>AI civic assistant</p>
            <h1 id="hero-title">Report a <em>civic issue</em></h1>
            <p className="hero-description">File a complaint in Kanpur Nagar or track its progress by chat, voice or Telegram.</p>
          </div>
          <div className="hero-chat" id="track-complaint" ref={webChat}>
            <Conversation command={command} onTryCall={()=>setMode('call')} onMessaging={()=>setMode('messaging')} telegram={config.telegram} telegramReceipts={config.telegramReceipts}/>
            {config.chat && <button className="inline-link" onClick={()=>setMode('agent')}>Open live chat <ExternalLink size={14}/></button>}
          </div>
        </div>
      </section>
      <HowItWorks onMessage={()=>setMode('messaging')} onCall={()=>setMode('call')} onTrack={()=>startWebTask(shortcuts[1])}/>
      <Questions onHelp={()=>startWebTask(shortcuts[2])} onMessage={()=>setMode('messaging')}/>
    </main>
    <footer className="site-footer"><div className="content">
      <div><Brand/><p>Civic assistant prototype for Kanpur Nagar</p></div>
      <nav aria-label="Footer"><a href="#top">Report an issue</a><a href="#how-it-works">How it works</a><a href="#faq">FAQs</a>
        <a href="/staff">Officer login <ArrowUpRight size={14}/></a></nav>
    </div></footer>
    {mode && <ModeDialog mode={mode} dismiss={()=>setMode('')} config={config} onWebTask={startWebTask}/>}
  </div>;
}

