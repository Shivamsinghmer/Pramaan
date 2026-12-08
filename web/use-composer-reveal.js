'use client';

import { useEffect, useRef } from 'react';
import { generate } from './motion/ui-generation';

// Match the transitions.dev homepage. Let the first interaction skip the whole reveal.
export function useComposerReveal(enabled) {
  const ref = useRef(null);
  useEffect(() => {
    const box = ref.current;
    if (!box || !enabled) return;
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const events = ['pointerdown', 'keydown', 'focusin'];
    let stopped = false, run, timer;
    function stop() {
      stopped = true;
      clearTimeout(timer);
      run?.cancel();
      box.removeAttribute('data-reveal-pending');
      events.forEach(name => document.removeEventListener(name, stop, true));
      motion.removeEventListener('change', stop);
      window.removeEventListener('resize', stop);
    }
    if (motion.matches || box.contains(document.activeElement) || (location.hash && location.hash !== '#top')) {
      stop();
      return;
    }
    events.forEach(name => document.addEventListener(name, stop, true));
    motion.addEventListener('change', stop);
    window.addEventListener('resize', stop);
    const timeout = new Promise(resolve => { timer = setTimeout(resolve, 600); });
    Promise.race([document.fonts?.ready, timeout]).then(() => {
      if (stopped) return;
      box.removeAttribute('data-reveal-pending');
      run = generate(box, { mode:'skeleton', duration:1600, reveal:'fade', revealAt:930, fadeDuration:475 });
      return run.finished;
    }).then(stop, stop);
    return stop;
  }, [enabled]);
  return ref;
}
