// One microphone for the whole page, and one recording at a time. A recording belongs to the part of the page that started it:
// that part gets the words, also when they are ready only later, and it alone shows that the microphone is on.
import { useEffect, useRef, useState } from 'react';
import { getEar, primeAudio, type Ear } from './voice';

export type Owner = { words: (t: string) => void; gone?: boolean };
let ear: Ear | null = null, owner: Owner | null = null, last: Owner | null = null, stopping = false, turn = 0;   // turn: which recording this is
let phase: 'idle' | 'starting' | 'listening' | 'working' = 'idle';
const wired = new WeakSet<Ear>(), watch = new Set<() => void>(), troubles = new Set<(state: string) => void>();
const tell = () => watch.forEach((f) => f());
const quiet = (f: () => unknown) => { void Promise.resolve().then(f).catch(() => {}); };

// Words whose owner has left the page wait for the chat box that takes them in.
let taker: ((t: string) => void) | null = null, kept = '';
const passOn = (t: string) => { if (taker) taker(t); else kept = kept ? `${kept} ${t}` : t; };
export const takeWords = (f: (t: string) => void) => { taker = f; if (kept) { f(kept); kept = ''; } return () => { if (taker === f) taker = null; }; };
export const onTrouble = (f: (state: string) => void) => { troubles.add(f); return () => { troubles.delete(f); }; };

const done = () => { phase = 'idle'; owner = null; stopping = false; tell(); };
export function setEar(e: Ear | null) {
  if (!e || phase !== 'idle') return;
  ear = e; tell();
  if (wired.has(e)) return; wired.add(e);   // Claude hands out the same one each time
  e.onFinal(({ text }) => { const to = owner ?? last; if (e !== ear || !to) return; if (to.gone) passOn(text); else to.words(text); });
  e.onState(({ state }) => {
    if (e !== ear || !owner) { if (state === 'listening') quiet(() => e.stop()); return; }
    if (state === 'idle') { done(); return; }
    if (state === 'listening' || state === 'working') { phase = state; if (state === 'listening' && stopping) quiet(() => e.stop()); } else troubles.forEach((f) => f(state));
    tell();
  });
}
export const state = () => ({ phase, owner });
export function start(o: Owner) {
  if (!ear || phase !== 'idle') return;
  const mine = ++turn; owner = last = o; phase = 'starting'; stopping = false; tell();
  Promise.resolve(ear.start()).catch(() => { if (turn === mine && owner) done(); });
}
// The words and the end carry no name of their recording, so the microphone stays taken until the recording itself says that it is over:
// also when it was stopped before it listened, while the browser may still be asking. Then it is stopped as soon as it opens.
// without an owner: whoever is recording
export function stop(o?: Owner) {
  if (!ear || !owner || (o && owner !== o)) return;
  const e = ear; stopping = true; quiet(() => e.stop());
}
export const leave = (o: Owner) => { o.gone = true; stop(o); };

// older browsers have no checkVisibility
const seen = (b: HTMLElement | null) => !!b && !b.closest('[inert]') && (b.checkVisibility ? b.checkVisibility({ visibilityProperty: true }) : b.getClientRects().length > 0 && getComputedStyle(b).visibility !== 'hidden');

// lasting: the words are written to the plan, so they arrive there also when that part of the page is gone by then
// It never records without its button: when the button can no longer be seen (another page on a phone, the panel turned over, another app in front), it stops.
export function useMicrophone(words: (t: string) => void, { lasting = false } = {}) {
  const [, tick] = useState(0), now = useRef(words); now.current = words;
  const [me] = useState<Owner>(() => ({ words: (t) => now.current(t) }));
  useEffect(() => { const f = () => tick((n) => n + 1); watch.add(f); me.gone = false; return () => { watch.delete(f); if (lasting) stop(me); else leave(me); }; }, []);
  const mine = owner === me, button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!mine || phase === 'working') return;
    const look = () => { if (document.hidden || !seen(button.current)) stop(me); };
    const t = setInterval(look, 200); document.addEventListener('visibilitychange', look);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', look); };
  });
  return { button, ready: !!ear, on: mine && phase === 'listening', working: mine && phase === 'working', busy: phase === 'working' || (!!owner && !mine), toggle: () => { primeAudio(); if (mine) stop(me); else start(me); } };
}
export const loadMicrophone = () => getEar().then(setEar);
