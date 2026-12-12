import { animate, type AnimationOptions, type DOMKeyframesDefinition } from 'motion';

export const PLAYFUL_CHANGE = 'tyroflow.playful';
export const READING_CHANGE = 'tyroflow.reading';
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
export const ease: [number, number, number, number] = [0.4, 0, 0.6, 1];
export const playful = () => { try { return localStorage.getItem(PLAYFUL_CHANGE) !== '0'; } catch { return true; } };
export const canMove = () => playful() && !reduced.matches
  && !document.querySelector(':is(.chat-body[data-reading], .drop.read):not([hidden] *, [inert] *)');

const stopIfStill = new Set<() => void>();
function updateMotion() {
  document.documentElement.toggleAttribute('data-motion-off', !playful() || reduced.matches);
  if (!canMove()) [...stopIfStill].forEach((finish) => finish());
}
updateMotion();
reduced.addEventListener('change', updateMotion);
window.addEventListener(PLAYFUL_CHANGE, updateMotion);
window.addEventListener(READING_CHANGE, updateMotion);
window.addEventListener('storage', (event) => { if (event.key === PLAYFUL_CHANGE) updateMotion(); });

export const setPlayful = (on: boolean) => {
  try { localStorage.setItem(PLAYFUL_CHANGE, on ? '1' : '0'); } catch { return; }
  window.dispatchEvent(new Event(PLAYFUL_CHANGE));
};

export function stopWhenStill(finish: () => void) {
  stopIfStill.add(finish);
  return () => { stopIfStill.delete(finish); };
}

const current = new WeakMap<Element, () => void>();

// Effects on top of app-owned layout. Restore the underlying styles when the effect finishes.
export function play(element: HTMLElement | SVGElement, keyframes: DOMKeyframesDefinition,
    options: AnimationOptions, complete?: () => void) {
  current.get(element)?.();
  if (!canMove()) { complete?.(); return; }
  const names = Object.keys(keyframes).map((key) => key.replace(/[A-Z]/g, (letter) => '-' + letter.toLowerCase()));
  const styles = names.map((name) => element.style.getPropertyValue(name));
  const animation = animate(element, keyframes, { ease, ...options });
  const clear = () => {
    unwatch();
    if (current.get(element) !== finish) return;
    current.delete(element);
    animation.stop();
    names.forEach((name, index) => element.style.setProperty(name, styles[index]));
  };
  const finish = () => { clear(); complete?.(); };
  const unwatch = stopWhenStill(finish);
  current.set(element, finish);
  void animation.then(() => { if (current.get(element) === finish) finish(); });
  return clear;
}
