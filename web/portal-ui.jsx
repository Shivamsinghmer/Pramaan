'use client';
import { useMotionPaused } from './use-motion-paused';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import VoiceAssistantCard from './voice-assistant';
import { Button, Disclosure, DisclosureGroup, DisclosurePanel, Heading } from 'react-aria-components';
import { IconSwap, Pause, Play, ArrowRight, Check, ChevronDown, WaterPump, MapPin, Phone, RotateCcw, Search, Send, Telegram, DocumentCheck, FileSearch, ChatQuestion } from './icons';

export function Mark({size=38}) {
  return <span className="mark" style={{width:size,height:size}} aria-hidden="true"><img src="/icon.svg" width={size} height={size} alt="" /></span>;
}

export function Brand() {
  return <a href="/" className="brand" aria-label="Pramaan home"><Mark/>Pramaan</a>;
}

export function TelegramIcon() {
  return <Telegram size={19} color="currentColor"/>;
}

// BoardUI Agent Thinking, wave variant. Only mounted while a request is pending.
export function AgentThinking() {
  const paused = useMotionPaused();
  const [phase,setPhase] = useState(0);
  useEffect(() => {
    if (paused) return;
    const timer = setInterval(()=>setPhase(p=>(p+1)%8),80);
    return ()=>clearInterval(timer);
  },[paused]);
  return <span className="thinking-wave" aria-hidden="true">
    {Array.from({length:9},(_,i)=>{
      const offset = (i%3+Math.floor(i/3))*3/16;
      const trail = (phase/8-offset+1)%1;
      return <i key={i} style={{opacity:paused ? .55 : .12+.88*Math.max(0,1-trail/.3)**1.5}}/>;
    })}
  </span>;
}

// Spectrum UI Status Tracker adapted for public complaint milestones.
export function StatusTracker({status}) {
  const activeIndex = status === 'Resolved' ? 4 : status === 'Awaiting confirmation' ? 2 :
    ['In progress','Site visited'].includes(status) ? 1 : 0;
  if (['Disputed','Not confirmed'].includes(status)) return null;
  return <ol className="progress-steps" aria-label="Complaint progress">
    {['Filed','Work','Review','Resolved'].map((label,index)=>{
      const completed=index<activeIndex || index===0;
      return <li key={label} data-done={completed} aria-current={index===Math.min(activeIndex,3)?'step':undefined}>
        <span>{completed?<Check size={12} strokeWidth={3}/>:null}</span>{label}
      </li>;
    })}
  </ol>;
}

const steps = [
  [DocumentCheck,'Describe the issue','Speak in Hindi or English, or type what happened and where. Review the details before you submit.'],
  [FileSearch,'Track the repair','Keep your reference handy to check the assigned department, latest update and expected completion date.'],
  [ChatQuestion,'Confirm the result','When the officer reports the work complete, tell Pramaan if the problem is fixed or still needs attention.'],
];

function RepairScene() {
  return <div className="repair-scene">
    <div className="repair-sheet">
      <div className="scene-line"><span className="water-icon"><WaterPump size={22}/></span>
        <div><strong>Handpump repair</strong><small><MapPin size={13}/>Govind Nagar market</small></div>
      </div>
      <div className="sample-desk">Water supply department</div>
      <ol className="repair-log">
        <li><Check size={13}/>Complaint filed<time>8 Dec</time></li>
        <li><Check size={13}/>Site visited<time>9 Dec</time></li>
        <li>Repair in progress<time>10 Dec</time></li>
      </ol>
    </div>
    <div className="repair-note"><span>Expected completion</span><strong>12 December</strong></div>
  </div>;
}

function FollowUpScene() {
  const [answer, setAnswer] = useState('');
  return <div className="follow-scene">
    <div className="scene-line"><TelegramIcon/><strong>Pramaan</strong><small>Telegram</small></div>
    <p>The officer marked the handpump repaired. Is water flowing again at Govind Nagar market?</p>
    {answer ? <div className="sample-answer" role="status">
      <b>{answer === 'yes' ? 'Yes, it’s fixed' : 'Still not working'}</b>
      <p>{answer === 'yes' ? 'Thanks for confirming. This sample case is now resolved.' : 'What’s still wrong? Tell us whether the officer visited so the district head can review it.'}</p>
      <button onClick={()=>setAnswer('')}><RotateCcw size={14}/>Try again</button>
    </div> : <div className="sample-choices">
      <button onClick={()=>setAnswer('yes')}>Yes, it’s fixed</button>
      <button onClick={()=>setAnswer('no')}>Still not working</button>
    </div>}
  </div>;
}

const stepDuration = 5000;

export function HowItWorks({onTrack,onCall,onMessage}) {
  const [step, setStep] = useState(0);
  const section = useRef(null);
  const preview = useRef(null);
  const previousBounds = useRef(null);
  const [inView, setInView] = useState(false);
  const [paused, setPaused] = useState(false);
  const motionPaused = useMotionPaused();
  const rotating = inView && !motionPaused && !paused;

  useEffect(() => {
    const observer = new IntersectionObserver(entries => setInView(entries.at(-1).intersectionRatio >= .3), {threshold:.3});
    observer.observe(section.current);
    return () => observer.disconnect();
  }, []);

  const select = useCallback(next => {
    if (next === step) return;
    previousBounds.current = preview.current.firstElementChild.getBoundingClientRect();
    setStep(next);
  }, [step]);

  useEffect(() => {
    if (!rotating) return;
    // The timer is independent of animation frame rate. Never change the
    // destination of the action someone is about to activate.
    const timer = setTimeout(() => {
      if (section.current.querySelector('.walk-action:is(:hover,:focus)')) setPaused(true);
      else select((step + 1) % steps.length);
    }, stepDuration);
    return () => clearTimeout(timer);
  }, [rotating, select, step]);

  // Morph only the preview, so a canvas or voice animation elsewhere cannot delay a step.
  useLayoutEffect(() => {
    const from = previousBounds.current;
    previousBounds.current = null;
    if (!from || motionPaused) return;
    const card = preview.current.firstElementChild;
    const to = card.getBoundingClientRect();
    if (!to.width || !to.height) return;
    const dx = from.x + from.width / 2 - to.x - to.width / 2;
    const dy = from.y + from.height / 2 - to.y - to.height / 2;
    const animation = card.animate([
      {transform:`translate(${dx}px,${dy}px) scale(${from.width/to.width},${from.height/to.height})`, filter:'blur(2px)', opacity:.55},
      {transform:'none',filter:'blur(0)',opacity:1},
    ], {duration:400, easing:'cubic-bezier(.22,1,.36,1)'});
    return () => animation.cancel();
  }, [step, motionPaused]);

  const [action,label,Icon] = [[onCall,'Start a voice call',Phone],[onTrack,'Check my complaint',Search],[onMessage,'Open Telegram guide',Send]][step];
  return <section ref={section} style={{'--step-duration':stepDuration+"ms"}} id="how-it-works" className="how content" aria-labelledby="how-title">
    <div className="walkthrough">
      <h2 id="how-title">From report to repair</h2>
      <div className="walk-steps" role="group" aria-label="Sample complaint stages">
        {steps.map(([StepIcon,title,body],i)=><button key={title} aria-controls="case-example" aria-pressed={step===i} onClick={()=>select(i)}>
          <span className="step-symbol"><StepIcon size={21}/></span><span><strong>{title}</strong><span className="step-detail" aria-hidden={step!==i}><span><span className="step-description">{body}</span></span></span></span>
          <ArrowRight size={17}/>
          {step===i && rotating && <span aria-hidden="true" className="step-progress"/>}
        </button>)}
      </div>
      <div className="walk-actions">
        <button className="primary walk-action" onClick={action}>
          <Icon size={16}/>{label}
        </button>
        {!motionPaused && <button className="walk-play" onClick={()=>setPaused(p=>!p)}
          aria-label={paused?'Resume walkthrough':'Pause walkthrough'} aria-controls="case-example">
          <IconSwap active={paused} first={Pause} second={Play} size={16}/>
        </button>}
      </div>
    </div>
    <div className="case-stage" id="case-example" data-step={step}
      onFocusCapture={()=>setPaused(true)} onClickCapture={()=>setPaused(true)} role="region" aria-label={steps[step][1]+' example'}>
      <div className="stage-art" ref={preview}>
        {step===0 ? <VoiceAssistantCard/> : step===1 ? <RepairScene/> : <FollowUpScene/>}
      </div>
      <span key={steps[step][1]} className="stage-caption">{['Sample voice report · Microphone off','Example timeline · Dates are illustrative','Sample follow-up · Replies stay on this page'][step]}</span>
    </div>
  </section>;
}

// Divided variant of BoardUI Accordion, using its React Aria disclosure structure.
export function Questions({onMessage,onHelp}) {
  const faqs=[
    ['What issues can I report?',<>Report drinking water, sanitation, electricity, road, ration and Anganwadi issues in Kanpur Nagar. <button className="inline-link" onClick={onHelp}>Ask Pramaan</button></>],
    ['Can I speak in Hindi?',<>Yes. Choose Try a call to speak in Hindi or English. You can also send a voice note of up to 30 seconds on <button className="inline-link" onClick={onMessage}>Telegram</button>.</>],
    ['Where do I find my complaint number?', 'Web chat and Telegram show a reference after you submit. On a call, Pramaan reads an eight-digit tracking number and a separate eight-digit PIN. Keep both private.'],
    ['How do I get updates on Telegram?',<>For a call complaint, verify the number and PIN in web chat. Choose Get Telegram receipt, open Telegram and tap Start. <button className="inline-link" onClick={onMessage}>See Telegram instructions</button></>],
    ['What if the work is still incomplete?', 'When you receive a follow-up, choose the option that says the issue is still open and tell us what remains. The district head can review your feedback.'],
    ['Can I use Pramaan in an emergency?', 'Pramaan is a civic complaint prototype and cannot dispatch emergency responders. For immediate danger, call 112 when it is safe to do so.'],
  ];
  return <section className="faq content" id="faq" aria-labelledby="faq-title"><div className="faq-copy">
      <h2 id="faq-title">Common questions</h2>
      <p>Find out what you can report, how to track it and what to do if the issue continues.</p>
      <button className="inline-link" onClick={onHelp}>Ask Pramaan <ArrowRight size={16}/></button></div>
    <DisclosureGroup className="questions">{faqs.map(([title,answer])=>
      <Disclosure key={title} id={title} className="question">
        <Heading level={3}><Button slot="trigger">{title}<ChevronDown size={19} aria-hidden/></Button></Heading>
        <DisclosurePanel className="answer"><p>{answer}</p></DisclosurePanel>
      </Disclosure>)}</DisclosureGroup></section>;
}
