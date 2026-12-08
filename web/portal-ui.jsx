'use client';
import { Button, Disclosure, DisclosureGroup, DisclosurePanel, Heading } from 'react-aria-components';
import { Check, ChevronDown, MapPin, MessagesSquare, UserRoundCheck } from 'lucide-react';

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
  [MessagesSquare,'Tell us what happened','Describe the issue and its location in chat, on a call or through Telegram.'],
  [UserRoundCheck,'Review and submit','Check the details before you confirm. Pramaan routes your report to the right desk.'],
  [MapPin,'Track the work','Save your reference to check progress and confirm whether the issue is fixed.'],
];

export function HowItWorks({onTrack}) {
  return <section id="how-it-works" className="how content" aria-labelledby="how-title">
    <h2 id="how-title">How it works</h2>
    <div className="steps">{steps.map(([Icon,title,body],i)=><article key={title}>
      <div className="step-icon"><Icon size={24} strokeWidth={1.8}/></div>
      <h3>{title}</h3><p>{body}</p>
    </article>)}</div>
    <div className="sample-stage">
      <div><span className="eyebrow">COMPLAINT TRACKING</span><h2>Follow every update</h2><p>See the latest status, the desk handling your complaint and the estimated completion date.</p>
      <button type="button" className="primary" onClick={onTrack}>Track a complaint</button></div>
      <div className="preview-art" aria-label="Example complaint in progress">
        <div className="example-ticket">
          <div className="example-title"><span>Sample complaint</span><span>In progress</span></div>
          <strong>Drinking water</strong><p><MapPin size={14}/>Govind Nagar</p>
          <StatusTracker status="In progress"/>
        </div>
      </div>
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
  return <section className="faq content" id="faq" aria-labelledby="faq-title"><h2 id="faq-title">Frequently asked questions</h2>
    <DisclosureGroup className="questions">{faqs.map(([title,answer])=>
      <Disclosure key={title} id={title} className="question">
        <Heading level={3}><Button slot="trigger">{title}<ChevronDown size={19} aria-hidden/></Button></Heading>
        <DisclosurePanel className="answer"><p>{answer}</p></DisclosurePanel>
      </Disclosure>)}</DisclosureGroup></section>;
}
