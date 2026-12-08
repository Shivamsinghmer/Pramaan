'use client';

import { useEffect, useRef, useState } from 'react';
import {
  ArrowDown, ArrowRight, ArrowUp, AudioLines, Check, ChevronRight, CircleHelp, ClipboardList, ExternalLink, MapPin,
  MessageCircle, MessagesSquare, Mic, Phone, PhoneOff, Send, ShieldCheck, X,
} from 'lucide-react';
import SarvamCall from './sarvam-call';
import Inbox, { remember, PriorityRequest } from './inbox';

const shortcuts = [
  { action: 'report', label: 'Register a complaint', icon: ClipboardList },
  { action: 'track', label: 'Track a complaint', icon: MapPin },
  { action: 'help', label: 'What can I report?', icon: CircleHelp },
];

function Mark({ size = 20 }) {
  return <span className="mark"><AudioLines size={size} strokeWidth={2.3} /></span>;
}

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
    <span className="ticket-status"><Check size={13} />{ticket.status}</span>
    <PriorityRequest ticket={ticket} session={session}/>
    {receiptSession && <TelegramReceipt session={receiptSession} reference={ticket.id} />}
  </div>;
}

function Conversation({ channel = 'web', command, onTryCall, canSpeak = false, initialGreeting, telegramReceipts = false }) {
  const [session] = useState(() => crypto.randomUUID());
  const [messages, setMessages] = useState(initialGreeting ? [{ role: 'assistant', text: initialGreeting }] : []);
  const [draft, setDraft] = useState('');
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(null);
  const [listening, setListening] = useState(false);
  const [speechNotice, setSpeechNotice] = useState('');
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
    if (!action || requestsPin) setDraft('');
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
    {channel === 'web' && <aside className="chat-shortcuts" aria-label="Suggested actions">
      <div className="shortcut-title">Start here</div>
      <div className="shortcuts">
        {shortcuts.map(({ action, label, icon: Icon }) => <button key={action} disabled={pending || Boolean(failed)} onClick={() => send(action, label)}>
          <Icon size={17} /><span>{label}</span><ChevronRight className="shortcut-arrow" size={15} />
        </button>)}
      </div>
    </aside>}
    <div className="chat-main">
      {(messages.length > 0 || pending) && <div className="transcript" ref={transcript} role="log" aria-label="Conversation">
        {messages.map((item, index) => <div key={index} className={`turn turn--${item.role}`}>
          {item.role === 'assistant' && <Mark size={15} />}
          <div className="bubble">
            <div>{item.text}</div>
            {item.ticket && <Ticket ticket={item.ticket} session={session} receiptSession={telegramReceipts && item.telegramReceipt ? session : undefined} />}
            {item.actions && index === messages.length - 1 && <div className="ticket-actions">
              <button disabled={pending || Boolean(failed)} onClick={() => send('submit', 'Submit complaint')}>Submit complaint</button>
              <button disabled={pending || Boolean(failed)} onClick={() => send('cancel', 'Cancel')}>Cancel</button>
            </div>}
          </div>
        </div>)}
        {pending && <div className="typing" role="status"><span className="typing-dots" aria-hidden="true"><i /><i /><i /></span>Pramaan is responding…</div>}
      </div>}
      {failed && <div className="form-error" role="alert">The response didn’t arrive. <button onClick={() => deliver(failed, true)}>Retry message</button></div>}
      {speechNotice && <div className="form-error" role="status">{speechNotice}</div>}
      <form className="composer" onSubmit={event => { event.preventDefault(); send(); }}>
        <div className="composer-input">
          {requestsPin ? <input ref={input} type="password" name="tracking-pin" aria-label="Tracking PIN"
            placeholder="Enter your eight-digit PIN" autoComplete="off" inputMode="numeric" maxLength={8} value={draft}
            onChange={event => setDraft(event.target.value.replace(/\D/g, ''))} /> : <textarea
            ref={input} rows={channel === 'web' ? 2 : 1} maxLength={1500} value={draft}
            aria-label="Your message"
            placeholder={channel === 'web' ? 'Describe an issue or ask for an update…' : 'Type your reply…'}
            onChange={event => setDraft(event.target.value)}
            onKeyDown={event => {
              if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                event.preventDefault();
                send();
              }
            }}
          />}
        </div>
        <div className="composer-buttons">
          {channel === 'web' && <button className="call-button" type="button" onClick={onTryCall}><Phone size={16} /> Try a call</button>}
          {canSpeak && <button className="call-button" type="button" onClick={toggleMic} aria-pressed={listening}><Mic size={16} /> {listening ? 'Stop listening' : 'Use microphone'}</button>}
          <button className="send-button" aria-label="Send message" type="submit"
            disabled={!draft.trim() || (requestsPin && draft.length !== 8) || pending || Boolean(failed)}><ArrowUp size={19} /></button>
        </div>
      </form>
    </div>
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
      <div className={`channel-icon ${call ? 'voice-icon' : 'message-icon'}`}>{call ? <Phone size={22} /> : <MessagesSquare size={22} />}</div>
      <h2 id="channel-title">{call ? 'Try a call' : agentChat ? 'Chat with Pramaan' : 'Message Pramaan'}</h2>
      <p>{call ? (embed || liveCall ? 'Speak with the Sarvam agent in your browser.' : 'Try a simulated call in your browser. You can speak or type during the demo.') : agentChat ? 'Chat with the connected Sarvam agent.' : 'Report an issue or check a complaint reference from your messaging app.'}</p>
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
  const [mode, setMode] = useState('');
  const [command, setCommand] = useState(null);
  const [config, setConfig] = useState({});
  const webChat = useRef(null);
  useEffect(() => {
    fetch('/api/config').then(response => response.ok ? response.json() : {}).then(setConfig).catch(() => {});
    if (window.location.hash === '#track-complaint') setCommand(shortcuts[1]);
  }, []);

  function openChat() {
    webChat.current.querySelector('textarea, input[name="tracking-pin"]')?.focus({ preventScroll: true });
    webChat.current.scrollIntoView({ block: 'center' });
  }

  function startWebTask({ action, label }) {
    setMode('');
    setCommand({ action, label });
    webChat.current?.scrollIntoView({ block: 'center' });
  }

  const messagingTitle = config.telegram ? (config.whatsapp ? 'Messaging' : 'Telegram') : config.whatsapp ? 'WhatsApp' : 'Messaging';

  return <>
    <header className="site-header relative z-10">
      <div className="header-content content flex items-center justify-between">
        <a className="brand inline-flex items-center" href="#top" aria-label="Pramaan home"><Mark /><span>pramaan<span className="brand-period">.</span></span></a>
        <nav className="flex items-center" aria-label="Main navigation">
          <a href="#channels">Ways to connect <ArrowDown size={14} /></a>
          <button className="nav-track inline-flex items-center" onClick={() => startWebTask(shortcuts[1])}>Track complaint <ArrowRight size={16} /></button>
        </nav>
      </div>
    </header>
    <Inbox/>
    <main id="top">
      <section className="hero relative isolate" aria-labelledby="hero-title">
        <div className="hero-ground" aria-hidden="true"><div className="hero-grid" /><div className="hero-contours" /></div>
        <div className="hero-inner content text-center">
          <div className="hero-copy">
            <p className="location"><MapPin size={14} /> Kanpur Nagar, Uttar Pradesh</p>
            <h1 id="hero-title">A voice for <em>your neighborhood.</em></h1>
            <p className="hero-description">Report a civic issue or check a complaint you’ve already filed. Start a chat, try a call, or message Pramaan.</p>
          </div>
          <div className="hero-chat mx-auto text-left" id="track-complaint" ref={webChat}>
            <div className="chat-heading flex items-center justify-between">
              <div><Mark size={17} /><div className="chat-identity"><strong>Pramaan assistant</strong><span>Web chat</span></div></div>
              {config.chat && <button onClick={() => setMode('agent')}>Open live chat <ExternalLink size={14} /></button>}
            </div>
            <Conversation command={command} onTryCall={() => setMode('call')} telegramReceipts={config.telegramReceipts}
              initialGreeting="Hi, I’m Pramaan. Tell me what happened in your area, or enter a complaint reference to check its status." />
          </div>
        </div>
      </section>
      <section className="channels content" id="channels" aria-labelledby="channels-title">
        <h2 id="channels-title">Choose how to connect</h2>
        <div className="channel-grid grid grid-cols-1 min-[720px]:grid-cols-3">
          <article className="channel-card">
            <span className="channel-icon web-icon"><MessageCircle size={21} /></span>
            <h3>Web chat</h3>
            <p>Report a local issue or look up a Pramaan reference.</p>
            <div className="channel-actions">
              <button onClick={() => startWebTask(shortcuts[0])}>Register a complaint</button>
              <button onClick={() => startWebTask(shortcuts[1])}>Track a complaint</button>
              <button className="link-button" onClick={openChat}>Open chat <ChevronRight size={15} /></button>
            </div>
          </article>
          <article className="channel-card">
            <span className="channel-icon voice-icon"><Phone size={21} /></span>
            <h3>Voice call</h3>
            <p>Speak with Pramaan in your browser using your microphone.</p>
            <div className="channel-actions">
              <button onClick={() => setMode('call')}>Try a call</button>
            </div>
          </article>
          <article className="channel-card">
            <span className="channel-icon message-icon">{config.telegram ? <Send size={21} /> : <MessagesSquare size={21} />}</span>
            <h3>{messagingTitle}</h3>
            <p>{config.telegramVoiceNotes ? 'Send a text or a short Hindi or English voice note.' : 'Report an issue or check a complaint from a messaging app.'}</p>
            <div className="channel-actions">
              {config.telegram && <a href={config.telegram} target="_blank" rel="noreferrer">Open Telegram <ExternalLink size={15} /></a>}
              {config.whatsapp && <a href={config.whatsapp} target="_blank" rel="noreferrer">Open WhatsApp <ExternalLink size={15} /></a>}
              <button className={config.telegram || config.whatsapp ? 'link-button' : undefined} onClick={() => setMode('messaging')}>
                {config.telegram ? 'Telegram guide' : 'View messaging options'} <ChevronRight size={15} />
              </button>
            </div>
          </article>
        </div>
      </section>
    </main>
    <footer className="site-footer"><div className="content flex flex-wrap items-center justify-between gap-2.5"><span className="footer-brand">pramaan<span className="brand-period">.</span></span><a className="font-bold hover:underline" href="/staff">Officer sign in</a><span><ShieldCheck size={16} /> Hackathon prototype · Kanpur Nagar</span></div></footer>
    {mode && <ModeDialog mode={mode} dismiss={() => setMode('')} config={config} onWebTask={startWebTask} />}
  </>;
}

