'use client';

import { useSyncExternalStore } from 'react';
import { flushSync } from 'react-dom';
import { IconSwap, Moon, Sun } from './icons';

function subscribe(notify) {
  const observer = new MutationObserver(notify);
  observer.observe(document.documentElement,{attributes:true,attributeFilter:['class']});
  return () => observer.disconnect();
}
export function useTheme() {
  return useSyncExternalStore(subscribe,()=>document.documentElement.classList.contains('dark')?'dark':'light',()=>'light');
}

// BoardUI theme toggle adapted to the Pramaan toolbar and the supplied CSS variables.
export function ThemeToggle() {
  const dark = useTheme()==='dark';
  function switchTheme(event) {
    const root = document.documentElement;
    const apply=()=>{
      const next=dark?'light':'dark';
      root.classList.toggle('dark',!dark);
      root.dataset.theme=next;
      try { localStorage.setItem('pramaan-theme',next); } catch {}
    };
    if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) return apply();
    const rect=event.currentTarget.getBoundingClientRect();
    const x=rect.left+rect.width/2, y=rect.top+rect.height/2;
    const radius=Math.hypot(Math.max(x,innerWidth-x),Math.max(y,innerHeight-y));
    root.style.setProperty('--theme-origin',x+'px '+y+'px');
    root.style.setProperty('--theme-radius',radius+'px');
    root.classList.add('theme-switching');
    const transition=document.startViewTransition(()=>flushSync(apply));
    transition.finished.finally(()=>root.classList.remove('theme-switching'));
  }
  return <button type="button" className="theme-switch" onClick={switchTheme} aria-label={dark?'Use light theme':'Use dark theme'}>
    <IconSwap active={dark} first={Moon} second={Sun} size={19}/>
  </button>;
}
