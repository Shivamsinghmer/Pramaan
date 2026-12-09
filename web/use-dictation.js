import { useEffect, useRef, useState } from 'react';
import { speechLocale } from '../shared/chat-languages.mjs';

export function useDictation({ language, chooseLanguage, setDraft, controls }) {
  const active = useRef(null);
  const [phase, setPhase] = useState('idle');
  const [notice, setNotice] = useState('');
  const [preview, setPreview] = useState('');

  useEffect(() => {
    if (notice !== 'hint') return;
    const timer = setTimeout(() => setNotice(''), 2500);
    return () => clearTimeout(timer);
  }, [notice]);

  function finish(run, commit, message = '') {
    if (active.current !== run) return;
    active.current = null;
    clearTimeout(run.timeout);
    if (!commit) run.recognition.abort();
    if (commit && run.text) setDraft(previous => appendSpeech(previous, run.text));
    setPreview('');
    setPhase('idle');
    setNotice(message || (commit && !run.text ? 'hint' : ''));
  }

  function cancel() {
    if (active.current) finish(active.current, false);
    setNotice('');
  }

  useEffect(() => {
    const hidden = () => { if (document.hidden) cancel(); };
    window.addEventListener('blur', cancel);
    document.addEventListener('visibilitychange', hidden);
    return () => {
      window.removeEventListener('blur', cancel);
      document.removeEventListener('visibilitychange', hidden);
      if (active.current) cancel();
    };
  }, [language]);

  function start(owner) {
    if (active.current) return;
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Recognition) return setNotice(controls.micUnavailable);
    window.speechSynthesis?.cancel();
    const recognition = new Recognition();
    const run = { recognition, owner, text: '', released: false };
    active.current = run;
    recognition.lang = speechLocale(language);
    recognition.continuous = owner !== 'toggle';
    recognition.interimResults = true;
    recognition.onresult = event => {
      if (active.current !== run) return;
      // Each event contains the entire result list, including revisions.
      const results = Array.from(event.results);
      const combine = parts => parts.map(r => r[0].transcript.trim()).filter(Boolean).join(' ');
      run.text = combine(results.filter(r => r.isFinal));
      setPreview(combine(results));
    };
    recognition.onerror = () => finish(run, false, controls.micError);
    recognition.onend = () => finish(run, true);
    setNotice('');
    setPhase('listening');
    try { recognition.start(); }
    catch { finish(run, false, controls.micError); }
  }

  function release(owner) {
    const run = active.current;
    if (!run || run.released || run.owner !== owner) return;
    run.released = true;
    setPhase('finishing');
    // stop() still delivers the last final transcript asynchronously.
    run.timeout = setTimeout(() => finish(run, false, controls.micError), 8000);
    try { run.recognition.stop(); }
    catch { finish(run, false, controls.micError); }
  }

  const hold = {
    onPointerDown(event) {
      if (!event.isPrimary || event.button !== 0 || active.current) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      start(event.pointerId);
    },
    onPointerUp: event => release(event.pointerId),
    onLostPointerCapture: event => release(event.pointerId),
    onPointerCancel(event) {
      if (active.current?.owner === event.pointerId) cancel();
    },
    onContextMenu: event => event.preventDefault(),
    onKeyDown(event) {
      if (event.key === 'Escape') return cancel();
      if (event.key !== ' ' && event.key !== 'Enter') return;
      event.preventDefault();
      if (!event.repeat) start(event.key);
    },
    onKeyUp: event => release(event.key),
    onBlur() {
      if (typeof active.current?.owner === 'string' && !active.current.released) cancel();
    },
  };
  // Opening a modal on pointerdown lets the same tap select a language on release.
  const pickLanguage = { onClick: () => chooseLanguage(() => setNotice('hint')) };
  return { hold: !language && chooseLanguage ? pickLanguage : hold, phase, preview, notice, cancel, active,
    toggle: () => active.current ? release('toggle') : start('toggle') };
}

export function appendSpeech(draft, text) {
  return (draft + (draft && !/\s$/.test(draft) ? ' ' : '') + text).slice(0, 1500);
}
