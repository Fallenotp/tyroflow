// New steps arrive in order. A tap skips the reveal without changing the chart.
import { steps } from 'motion';
import { canMove, play } from './ui-motion';

const entrances = [
  ['translateY(-90px)', 0.56],
  ['translateX(-70px)', 0.48],
  ['scale(.3)', 0.46],
  ['perspective(600px) rotateX(-88deg)', 0.56],
  ['scale(.6) rotate(-6deg)', 0.48],
] as const;
const STEP = 0.32, LONGEST = 6;
let until = 0, n = 0, lastStyle = -1;
const pending = new Set<() => void>();
const arrival = new Map<string, number>();
const active = () => performance.now() < until;

export function building() {
  if (!canMove()) return;
  if (!active()) { n = 0; arrival.clear(); }
  until = performance.now() + 1400;
}

export function skipBuild() {
  until = 0;
  for (const stop of pending) stop();
  pending.clear();
}

export function entrance(id: string) {
  if (!active() || !canMove()) return null;
  let style: number;
  do { style = Math.floor(Math.random() * entrances.length); } while (style === lastStyle);
  lastStyle = style;
  const index = n++;
  const delay = index < 8 ? index * STEP : LONGEST - (LONGEST - 8 * STEP) * Math.exp(-(index - 8) / 42);
  const [transform, duration] = entrances[style];
  arrival.set(id, performance.now() + (delay + duration) * 1000);
  until = performance.now() + 1400 + delay * 1000;
  return { delay, duration, transform };
}

export function playEntrance(el: HTMLDivElement, entry: NonNullable<ReturnType<typeof entrance>>) {
  if (!active()) return;
  const { delay, duration, transform } = entry;
  const label = el.querySelector<HTMLElement>('.box-label');
  const chars = Math.max(1, Array.from(label?.textContent || '').length);
  const cleanups = [
    play(el, { opacity: [0, 1], transform: [transform, 'none'] },
      { duration, delay, transform: { type: 'spring', duration, bounce: 0.18 } }),
    label && play(label, { clipPath: ['inset(-4px 100% -4px -4px)', 'inset(-4px -4px -4px -4px)'] },
      { duration: Math.min(0.22, chars * 0.018), delay: delay + 0.14, ease: steps(chars) }),
  ];
  const stop = () => { cleanups.forEach((clear) => { if (clear) clear(); }); pending.delete(stop); };
  pending.add(stop);
  const timeout = window.setTimeout(() => pending.delete(stop), (delay + duration + 0.1) * 1000);
  return () => { window.clearTimeout(timeout); stop(); };
}

export function lineWait(from: string, to: string) {
  if (!active()) return null;
  return Math.max(0, (Math.max(arrival.get(from) ?? 0, arrival.get(to) ?? 0) - performance.now()) / 1000);
}

export function playLine(el: Element, wait: number, label: HTMLElement) {
  const cleanups = [play(label, { opacity: [0, 1] }, { delay: wait, duration: 0.18 })];
  for (const path of Array.from(el.querySelectorAll<SVGPathElement>('path'))) {
    if (path.dataset.drawn || getComputedStyle(path).fill !== 'none') continue;
    let length = 0;
    try { length = path.getTotalLength(); } catch { continue; }
    if (length <= 8) continue;
    path.dataset.drawn = '1';
    cleanups.push(play(path, { strokeDasharray: [String(length), String(length)], strokeDashoffset: [length, 0] },
      { delay: wait, duration: 0.42 }));
  }
  const stop = () => { cleanups.forEach((clear) => clear?.()); pending.delete(stop); };
  pending.add(stop);
  const timeout = window.setTimeout(() => pending.delete(stop), (wait + 0.5) * 1000);
  return () => { window.clearTimeout(timeout); stop(); };
}
