'use client';
import { useState } from 'react';
import VoiceAssistantCard from './voice-assistant';
import { Button, Disclosure, DisclosureGroup, DisclosurePanel, Heading } from 'react-aria-components';
import { ArrowRight, Check, ChevronDown, Droplets, MapPin, Phone, RotateCcw, Search, Send } from 'lucide-react';

export function Mark({size=38}) {
  return <span className="mark" style={{width:size,height:size}} aria-hidden="true"><img src="/icon.svg" width={size} height={size} alt="" /></span>;
}

export function Brand() {
  return <a href="/" className="brand" aria-label="Pramaan home"><Mark/>Pramaan</a>;
}

export function TelegramIcon() {
  return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <circle cx="12" cy="12" r="12" fill="#299edc"/>
    <path fill="white" d="M5 11.6c3.7-1.6 7.6-3.3 12.1-5.1.9-.3 1.4.1 1.2 1.2l-1.9 9.2c-.1.9-.7 1.2-1.5.7l-4-2.9c-.5-.4-.5-.7.1-1.3l4.4-4.1c.3-.4 0-.5-.4-.3l-5.8 3.8c-.6.4-1 .5-1.7.3l-2.4-.7c-.8-.2-.8-.6-.1-.8Z"/>
  </svg>;
}

// BoardUI Spinner, compact JSX adaptation in currentColor.
export function Spinner() {
  return <span className="spinner" aria-hidden="true">
    {[[110,22,3.2,.32,8],[200,9,1.2,.6,4],[290,0,0,1,2]].map(([arc,lag,blur,opacity,width])=>{
      const mask='radial-gradient(circle, transparent '+(7-width/2)+'px, #000 '+(7.5-width/2)+'px, #000 '+(6.5+width/2)+'px, transparent '+(7+width/2)+'px)';
      return <i key={arc} style={{filter:'blur('+blur+'px)',opacity,rotate:-lag+'deg'}}><i style={{background:'conic-gradient(transparent '+(360-arc)+'deg,currentColor)',maskImage:mask}}/></i>;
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
  ['Describe the issue','Speak in Hindi or English, or type what happened and where. Review the details before you submit.'],
  ['Track the repair','Keep your reference handy to check the assigned department, latest update and expected completion date.'],
  ['Confirm the result','When the officer reports the work complete, tell Pramaan if the problem is fixed or still needs attention.'],
];

function RepairScene() {
  return <div className="repair-scene">
    <div className="repair-sheet">
      <div className="scene-line"><span className="water-icon"><Droplets size={22}/></span>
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

export function HowItWorks({onTrack,onCall,onMessage}) {
  const [step, setStep] = useState(0);
  const [action,label,Icon] = [[onCall,'Start a voice call',Phone],[onTrack,'Check my complaint',Search],[onMessage,'Open Telegram guide',Send]][step];
  return <section id="how-it-works" className="how content" aria-labelledby="how-title">
    <div className="walkthrough">
      <div className="eyebrow">How it works</div>
      <h2 id="how-title">From report to repair</h2>
      <div className="walk-steps" role="group" aria-label="Sample complaint stages">
        {steps.map(([title,body],i)=><button key={title} aria-controls="case-example" aria-pressed={step===i} onClick={()=>setStep(i)}>
          <span className="step-num">0{i+1}</span><span><strong>{title}</strong>{step===i && <span className="step-description">{body}</span>}</span>
          <ArrowRight size={17}/>
        </button>)}
      </div>
      <button className="primary walk-action" onClick={action}><Icon size={16}/>{label}</button>
    </div>
    <div className="case-stage" id="case-example" data-step={step} role="region" aria-label={steps[step][0]+' example'}>
      <div className="stage-art" key={step}>
        {step===0 ? <VoiceAssistantCard/> : step===1 ? <RepairScene/> : <FollowUpScene/>}
      </div>
      <span className="stage-caption">{['Sample voice report · Microphone off','Example timeline · Dates are illustrative','Sample follow-up · Replies stay on this page'][step]}</span>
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
  return <section className="faq content" id="faq" aria-labelledby="faq-title"><div className="faq-copy"><div className="eyebrow">Help centre</div>
      <h2 id="faq-title">Filing a complaint</h2>
      <p>Find out what you can report, how to track it and what to do if the issue continues.</p>
      <button className="inline-link" onClick={onHelp}>Ask Pramaan <ArrowRight size={16}/></button></div>
    <DisclosureGroup className="questions">{faqs.map(([title,answer])=>
      <Disclosure key={title} id={title} className="question">
        <Heading level={3}><Button slot="trigger">{title}<ChevronDown size={19} aria-hidden/></Button></Heading>
        <DisclosurePanel className="answer"><p>{answer}</p></DisclosurePanel>
      </Disclosure>)}</DisclosureGroup></section>;
}
