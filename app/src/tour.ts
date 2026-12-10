// The tour: a short walk round the screen for someone opening Tyroflow for the first time. It points at one thing at a
// time, says what it is for in a sentence, and where there is a choice to make it offers the choice right there.
// The pointing and the dimming are driver.js (MIT). The words and the choices are ours.
import { driver, type DriveStep } from 'driver.js';
import 'driver.js/dist/driver.css';
import { setPlayful } from './buildup';

const set = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch {} };
const get = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
export const tourSeen = () => get('tyroflow.tour') != null;
export const skipTour = () => set('tyroflow.tour', 'skipped');

type Choice = { key: string; a: [string, string]; b: [string, string]; now: () => string; pick?: (v: string) => void };
const CHOICES: Record<string, Choice> = {
  playful: { key: 'tyroflow.playful', a: ['Playful', '1'], b: ['Calm', '0'], now: () => (get('tyroflow.playful') === '0' ? '0' : '1'), pick: (v) => setPlayful(v === '1') },
  box: { key: 'tyroflow.smallBox', a: ['Grow as I type', ''], b: ['Keep it small', '1'], now: () => (get('tyroflow.smallBox') === '1' ? '1' : '') },
  names: { key: 'tyroflow.paperDetails', a: ['Plain names', '0'], b: ['Show the file names too', '1'], now: () => (get('tyroflow.paperDetails') === '1' ? '1' : '0') },
};
// puts the two buttons for a choice inside the tour's box, with the one in use marked
const offer = (id: string) => (pop: any) => {
  const c = CHOICES[id]; const row = document.createElement('div'); row.className = 'tour-choice'; row.setAttribute('data-testid', `tour-choice-${id}`);
  const paint = () => row.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String((b as HTMLElement).dataset.v === c.now())));
  [c.a, c.b].forEach(([label, v]) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = label; b.dataset.v = v; b.onclick = () => { set(c.key, v); c.pick?.(v); paint(); }; row.appendChild(b); });
  pop.description.after(row); paint();
};

const STEPS: (DriveStep & { need?: string })[] = [
  { element: '[data-testid="chat-input"]', popover: { title: 'Talk here', description: 'Say your idea however it comes out. Your AI asks questions and draws the plan as you go.' } },
  { element: '[data-testid="pane-canvas"]', popover: { title: 'Your plan is drawn here', description: 'Each box is a step. Press one to read what it does in plain words. Press a line to see what one step hands to the next.' } },
  { element: '.shell-bar .tabs', popover: { title: 'What is on screen', description: 'These open and close the panels: the chat, the scratch pad for loose ideas, and the plan written out to read.' } },
  { element: '[data-testid="tidy"]', popover: { title: 'The broom', description: 'If the chart gets messy, this puts every step back in a neat, even order.' } },
  { element: '[data-testid="pane-canvas"]', popover: { title: 'How should it move?', description: 'Steps arrive one at a time as the plan is drawn. Playful gives each one its own entrance. Calm keeps it simple.', onPopoverRender: offer('playful') } },
  { element: '[data-testid="chat-input"]', popover: { title: 'The box you type in', description: 'It can grow as a long message gets longer, so you can read it back before sending. Or it can stay small.', onPopoverRender: offer('box') } },
  { element: '.shell-bar .tabs', popover: { title: 'How the plan pages are named', description: 'The written plan has pages such as Rules and Jobs to do. Plain names are enough for most people. If you work with the files themselves, show their file names too.', onPopoverRender: offer('names') } },
  { element: '[data-testid="chat-set-btn"]', popover: { title: 'Everything can be changed later', description: 'Every choice you just made, and the rest, is in Settings. You can also take this tour again from there. That is all: say your idea and watch it get drawn.' } },
];

export function startTour() {
  const steps = STEPS.filter((s) => document.querySelector((s.need || s.element) as string)).map(({ need: _n, ...s }) => s);
  const d = driver({ showProgress: true, progressText: '{{current}} of {{total}}', nextBtnText: 'Next', prevBtnText: 'Back', doneBtnText: 'Done', allowClose: true, overlayOpacity: 0.55, stagePadding: 6, stageRadius: 12, popoverClass: 'tour-pop', steps,
    onDestroyed: () => set('tyroflow.tour', 'done') });
  d.drive();
  return d;
}
