'use client';

import { useEffect, useRef, useState } from 'react';
import { useTheme } from './theme-toggle';
import { useMotionPaused } from './use-motion-paused';
import { VoiceBeam } from 'voice-glow';
import { PhoneOff } from './icons';

// Adapted from transitions.dev Community, Voice Assistant Card (c85AR0dBjUE).
const wordMs = 280;

function SwapText({ value, reduced }) {
  const [shown, setShown] = useState(value);
  useEffect(() => {
    if (reduced || value === shown) return;
    const timer = setTimeout(() => setShown(value), 150);
    return () => clearTimeout(timer);
  }, [value, shown, reduced]);
  return <span aria-live="polite" key={shown} className={value === shown ? 'va-enter' : 'va-exit'}>
    {reduced ? value : shown}
  </span>;
}

function speechLevel() {
  const t = Date.now();
  const v = .55 + Math.sin(t / 150) * .22 + Math.sin(t / 61) * .12 + Math.sin(t / 37) * .08;
  return Math.max(.06, Math.min(1, v)) * .6;
}

export default function VoiceAssistantCard({tr = en=>en}) {
  const words=tr('Hindi, please. I want to report a broken hand pump.','हिंदी में। हमारी गली का हैंडपंप खराब है।','اردو میں۔ ہماری گلی کا ہینڈ پمپ خراب ہے۔').split(' ');
  const captions={idle:tr('Play voice demo','उदाहरण चलाएँ','نمونہ چلائیں'), listening:tr('Listening…','सुन रहे हैं…','سن رہے ہیں…'),thinking:tr('One moment','एक पल','ایک لمحہ')};
  const [phase, setPhase] = useState('idle');
  const [count, setCount] = useState(0);
  const [run, setRun] = useState(0);
  const live = phase === 'listening';
  useEffect(() => {
    if (phase === 'idle') return;
    if (phase === 'thinking') {
      const timer = setTimeout(() => setPhase('idle'), 1800);
      return () => clearTimeout(timer);
    }
    const timers = words.map((_, i) => setTimeout(() => setCount(i + 1), 400 + i * wordMs));
    timers.push(setTimeout(() => setPhase('thinking'), 400 + words.length * wordMs + 500));
    return () => timers.forEach(clearTimeout);
  }, [phase]);

  function toggle() {
    if (live) {
      setCount(words.length);
      setPhase('thinking');
    } else {
      setCount(0);
      setRun(n => n + 1);
      setPhase('listening');
    }
  }

  return <VoicePanel tr={tr} badge={tr('Demo','उदाहरण','نمونہ')} live={live} processing={phase === 'thinking'}
    caption={captions[phase]} actionLabel={live ? tr('Finish voice demo','उदाहरण रोकें','نمونہ روکیں') : captions.idle} onAction={toggle}>
    <p key={run} className="va-transcript" aria-hidden="true">{run > 0 && words.map((word,i) =>
      <span key={i}><span className={i < count ? 'is-in' : ''}>{word}</span>{' '}</span>)}</p>
    <span className="sr-only" role="status">{count === words.length ? words.join(' ') : ''}</span>
  </VoicePanel>;
}

export function VoicePanel({tr, badge, live = false, processing = false, ending = false, greeting = true, caption, actionLabel, onAction, children}) {
  const paused = useMotionPaused();
  const theme = useTheme();
  const card = useRef(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting));
    observer.observe(card.current);
    return () => observer.disconnect();
  }, []);

  return <div className="va-card" ref={card}>
    <VoiceBeam className="va-beam" active={visible && !paused} level={live ? speechLevel : .06}
      processing={processing} theme={theme}>
      <div className="va-content">
        <div className="va-top"><img src="/icon.svg" width="34" height="34" alt=""/>
          <div><strong>Pramaan</strong><small>{tr('Voice assistant','आवाज़ से सहायता','صوتی معاون')}</small></div>
          <span className="sample-label">{badge}</span>
        </div>
        <div className="va-body">
          {greeting && <div className="va-bubble-row"><p className="va-bubble"><span>{tr('Which language would you prefer?','आप किस भाषा में बात करना चाहेंगे?','آپ کس زبان میں بات کرنا چاہیں گے؟')}</span></p></div>}
          {children}
        </div>
        <div className="va-bottom">
          <span className="va-caption"><SwapText value={caption} reduced={paused}/></span>
          <button type="button" className="va-mic" data-live={live} onClick={onAction}
            aria-label={actionLabel} title={actionLabel}>
            {ending ? <PhoneOff size={18}/> : <span className="va-wave" aria-hidden="true"><i/><i/><i/><i/><i/></span>}
          </button>
        </div>
      </div>
    </VoiceBeam>
  </div>;
}
