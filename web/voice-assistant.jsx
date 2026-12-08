'use client';

import { useEffect, useRef, useState } from 'react';
import { useTheme } from './theme-toggle';
import { useMotionPaused } from './use-motion-paused';
import { VoiceBeam } from 'voice-glow';

// Adapted from transitions.dev Community, Voice Assistant Card (c85AR0dBjUE).
const words = 'The handpump near Govind Nagar market has been dry for a week.'.split(' ');
const captions = { idle:'Play voice demo', listening:'Listening…', thinking:'One moment' };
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

export default function VoiceAssistantCard() {
  const [phase, setPhase] = useState('idle');
  const [count, setCount] = useState(0);
  const [run, setRun] = useState(0);
  const paused = useMotionPaused();
  const theme = useTheme();
  const live = phase === 'listening';
  const card = useRef(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting));
    observer.observe(card.current);
    return () => observer.disconnect();
  }, []);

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

  return <div className="va-card" ref={card}>
    <VoiceBeam className="va-beam" active={visible && !paused} level={live ? speechLevel : .06}
      processing={phase === 'thinking'} theme={theme}>
      <div className="va-content">
        <div className="va-top"><img src="/icon.svg" width="34" height="34" alt=""/>
          <div><strong>Pramaan</strong><small>Voice assistant</small></div>
          <span className="sample-label">Demo</span>
        </div>
        <div className="va-body">
          <div className="va-bubble-row"><p className="va-bubble"><span>What happened, and where?</span></p></div>
          <p key={run} className="va-transcript" aria-hidden="true">{run > 0 && words.map((word,i) =>
            <span key={i}><span className={i < count ? 'is-in' : ''}>{word}</span>{' '}</span>)}</p>
          <span className="sr-only" role="status">{count === words.length ? words.join(' ') : ''}</span>
        </div>
        <div className="va-bottom">
          <span className="va-caption"><SwapText value={captions[phase]} reduced={paused}/></span>
          <button type="button" className="va-mic" data-live={live} onClick={toggle}
            aria-label={live ? 'Finish voice demo' : 'Play voice demo'}>
            <span className="va-wave" aria-hidden="true"><i/><i/><i/><i/><i/></span>
          </button>
        </div>
      </div>
    </VoiceBeam>
  </div>;
}
