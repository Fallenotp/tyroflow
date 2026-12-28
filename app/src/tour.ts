// The tour: a short walk round the screen for someone opening Tyroflow for the first time. It points at one thing at a
// time, says what it is for in a sentence, and where there is a choice to make it offers the choice right there.
// The pointing and the dimming are driver.js (MIT). The words and the choices are ours.
import { driver, type DriveStep, type PopoverDOM } from 'driver.js';
import 'driver.js/dist/driver.css';
import { setPlayful } from './buildup';
import { isPhone } from './live';
import { changeUsage, readUsage, usageDescription } from './usage';

const set = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch {} };
const get = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
export const tourSeen = () => get('tyroflow.tour') != null;
export const skipTour = () => set('tyroflow.tour', 'skipped');

type Choice = {
  a: [string, string]; b: [string, string];
  now: () => string; pick: (v: string) => void | Promise<void>;
};
const CHOICES: Record<string, Choice> = {
  playful: { a: ['Playful', '1'], b: ['Calm', '0'], now: () => (get('tyroflow.playful') === '0' ? '0' : '1'), pick: (v) => setPlayful(v === '1') },
  box: { a: ['Grow as I type', ''], b: ['Keep it small', '1'], now: () => (get('tyroflow.smallBox') === '1' ? '1' : ''), pick: (v) => set('tyroflow.smallBox', v) },
  names: { a: ['Plain names', '0'], b: ['Show the file names too', '1'], now: () => (get('tyroflow.paperDetails') === '1' ? '1' : '0'), pick: (v) => set('tyroflow.paperDetails', v) },
};
const renderChoice = (after: HTMLElement, id: string, c: Choice) => {
  const row = document.createElement('div');
  row.className = 'tour-choice';
  row.setAttribute('data-testid', `tour-choice-${id}`);
  const status = document.createElement('span');
  status.setAttribute('role', 'alert');
  const buttons = [c.a, c.b].map(([label, v]) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    button.onclick = async () => {
      buttons.forEach(({ button }) => { button.disabled = true; });
      status.textContent = '';
      try { await c.pick(v); }
      catch { status.textContent = 'Could not save your choice. Try again.'; }
      buttons.forEach(({ button, v }) => {
        button.disabled = false;
        button.setAttribute('aria-pressed', String(v === c.now()));
      });
      if (row.isConnected) button.focus();
    };
    button.setAttribute('aria-pressed', String(v === c.now()));
    row.append(button);
    return { button, v };
  });
  row.append(status);
  after.after(row);
};
const offer = (id: string) => (pop: PopoverDOM) => renderChoice(pop.description, id, CHOICES[id]);
const offerUsage = (pop: PopoverDOM, refresh: () => void) => {
  const text = document.createElement('p');
  pop.description.append(text);
  void readUsage().then((usage) => {
    if (!usage || !text.isConnected) return;
    text.textContent = usage.configured ? usageDescription : `${usageDescription} No receiver is set up.`;
    let enabled = usage.enabled;
    renderChoice(pop.description, 'usage', {
      a: ['Share numbers', '1'], b: ["Don't share", '0'],
      now: () => enabled ? '1' : '0',
      pick: async (v) => {
        const next = await changeUsage(v === '1');
        if (!next) throw new Error('Usage setting could not be saved');
        enabled = next.enabled;
      },
    });
    refresh();
  });
};

// `on` is the panel a stop is about. A phone shows one at a time, so there it is brought to the screen first; a wide window is left as it is
const STEPS: (DriveStep & { need?: string; on?: string })[] = [
  { on: 'chat', element: '[data-testid="chat-input"]', popover: { title: 'Talk here', description: 'Say your idea however it comes out. Your AI asks questions and draws the plan as you go. If you have a notebook set up, try “Make me a quiz on how logins work.” It will show up right here when it’s ready.' } },
  { on: 'canvas', element: '[data-testid="pane-canvas"]', popover: { title: 'Your plan is drawn here', description: 'Each box is a step. Press one to read what it does in plain words. Press a line to see what one step hands to the next.' } },
  { element: '.shell-bar .tabs', popover: { title: 'What is on screen', description: 'These open and close the panels: the chat, the scratch pad for loose ideas, and the plan written out to read.' } },
  { on: 'canvas', element: '[data-testid="tidy"]', popover: { title: 'The broom', description: 'If the chart gets messy, this puts every step back in a neat, even order.' } },
  { on: 'canvas', element: '[data-testid="pane-canvas"]', popover: { title: 'How should it move?', description: 'Steps arrive one at a time as the plan is drawn. Playful gives each one its own entrance. Calm keeps it simple.', onPopoverRender: offer('playful') } },
  { on: 'chat', element: '[data-testid="chat-input"]', popover: { title: 'The box you type in', description: 'It can grow as a long message gets longer, so you can read it back before sending. Or it can stay small.', onPopoverRender: offer('box') } },
  { element: '.shell-bar .tabs', popover: { title: 'How the plan pages are named', description: 'The written plan has pages such as Rules and Jobs to do. Plain names are enough for most people. If you work with the files themselves, show their file names too.', onPopoverRender: offer('names') } },
  { on: 'chat', element: '[data-testid="chat-set-btn"]', popover: { title: 'Everything can be changed later', description: 'You can change your choices or take this tour again from Settings.', popoverClass: 'tour-pop tour-pop-usage', onPopoverRender: (pop, { driver: tour }) => offerUsage(pop, () => tour.refresh()) } },
];

// pressing the page's own name changes only what a phone shows, never which panels a wide window has open
const turnTo = (id: string) => document.querySelector<HTMLElement>(`[data-testid="btn-${id}"]`)?.click();

export function startTour() {
  const stops = STEPS.filter((s) => (isPhone() && s.on) || document.querySelector((s.need || s.element) as string)), steps = stops.map(({ need: _n, on: _o, ...s }) => s);
  let wait: ReturnType<typeof setTimeout>;
  // a stop whose thing is not on the screen even after its panel is shown is stepped over; closing the tour cancels a step under way
  const go = (by: number, at = (d.getActiveIndex() ?? 0) + by) => {
    const s = stops[at]; if (!s) { if (by > 0) d.destroy(); return; }
    if (s.on && isPhone()) turnTo(s.on);
    clearTimeout(wait); wait = setTimeout(() => { if (!d.isActive()) return; const el = document.querySelector<HTMLElement>(s.element as string); if (el && el.getBoundingClientRect().width > 0) d.moveTo(at); else go(by, at + by); }, s.on ? 80 : 0);
  };
  const d = driver({ showProgress: true, progressText: '{{current}} of {{total}}', nextBtnText: 'Next', prevBtnText: 'Back', doneBtnText: 'Done', allowClose: true, overlayOpacity: 0.55, stagePadding: 6, stageRadius: 12, popoverClass: 'tour-pop', steps,
    onNextClick: () => go(1), onPrevClick: () => go(-1),
    onDestroyed: () => { clearTimeout(wait); set('tyroflow.tour', 'done'); } });
  if (stops[0]?.on && isPhone()) turnTo(stops[0].on);
  setTimeout(() => d.drive(), 80);
  return d;
}
