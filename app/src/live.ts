// What is on the chart right now, shared with the other panels so they update as the chart changes.
import { chatAside } from './voice';
import { useSyncExternalStore } from 'react';
let current: any = { nodes: [], edges: [] };
const subs = new Set<() => void>();
export const setSurface = (json: any) => { current = json; subs.forEach((f) => f()); };
export const useSurface = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => current);

// Changes to the chart (from the + button or from the AI's reply) go through here, so they are logged and re-applied on reopening.
let applier: ((op: any) => void) | null = null;
export const registerApplier = (f: ((op: any) => void) | null) => { applier = f; };
export const applyOp = (op: any) => applier?.(op);

// Which drop-down is open. Only one at a time.
let openId: string | null = null;
const openSubs = new Set<() => void>();
export const setOpen = (id: string | null) => { openId = id; openSubs.forEach((f) => f()); };
export const useOpen = () => useSyncExternalStore((f) => { openSubs.add(f); return () => openSubs.delete(f); }, () => openId);
// A phone is a phone whichever way it is held and whether or not its keyboard is open, so a touch device goes by its screen, not its window.
// The styles follow the same answer through two marks on the page: is-phone (one page at a time) and is-touch (room for a finger).
export const hasTouch = () => typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches;
export const isPhone = () => typeof window !== 'undefined' && (window.innerWidth < 700 || (hasTouch() && Math.min(window.screen.width, window.screen.height) < 600));
export const isTouch = () => hasTouch() || isPhone();
const mark = () => { const c = document.documentElement.classList; c.toggle('is-phone', isPhone()); c.toggle('is-touch', isTouch()); };
// A phone's keyboard can cover the page without making it smaller, so the app is told how much of the screen can really be seen.
// what is being typed in is brought into what can be seen; the page itself stays put (body), because it already follows the window
const keep = () => setTimeout(() => { const e = document.activeElement as HTMLElement | null, h = document.documentElement; if (!e?.matches('input, textarea') || !h.style.getPropertyValue('--seen') || h.classList.contains('is-tight')) return; e.scrollIntoView({ block: 'nearest' }); document.body.scrollTop = 0; }, 60);
const seen = () => { const v = window.visualViewport, s = document.documentElement.style, was = s.getPropertyValue('--seen'); const zoomed = !!v && v.scale > 1.01;   // looking closer changes nothing, but the keyboard can go away meanwhile
  if (!v || !isTouch() || Math.max(window.innerHeight, document.documentElement.clientHeight) - v.height * v.scale < 80) { s.removeProperty('--seen'); s.removeProperty('--seen-top'); } else if (!zoomed) { s.setProperty('--seen', `${Math.max(48, Math.round(v.height))}px`); s.setProperty('--seen-top', `${Math.round(v.offsetTop)}px`); }
  // held sideways, an iPhone's keyboard leaves about 70 px, and with several tabs open Safari even reports less than nothing: then only the box being typed in is shown (is-tight in the styles), one line high at least
  document.documentElement.classList.toggle('is-tight', parseFloat(s.getPropertyValue('--seen')) < 150); document.documentElement.classList.toggle('is-typing', !!s.getPropertyValue('--seen')); if (s.getPropertyValue('--seen') !== was) keep(); };
if (typeof document !== 'undefined') {
  const look = () => { mark(); seen(); }; look(); window.addEventListener('resize', look); document.addEventListener('focusin', keep);
  window.matchMedia?.('(pointer: coarse)').addEventListener?.('change', () => window.dispatchEvent(new Event('resize')));
  ['resize', 'scroll'].forEach((e) => window.visualViewport?.addEventListener(e, () => { seen(); window.dispatchEvent(new Event('tyroflow:seen')); }));
}

// Ask the frame to show a panel (used when you highlight words in the plan and want to talk about them).
const showSubs = new Set<(id: string) => void>();
export const onShow = (f: (id: string) => void) => { showSubs.add(f); return () => { showSubs.delete(f); }; };
export const showPanel = (id: string) => showSubs.forEach((f) => f(id));

// Pressing a step shows the chart and that step's panel side by side. The other panels are put aside, not lost:
// closing the step panel brings them back.
const stepSubs = new Set<(on: boolean) => void>();
export const onStepFocus = (f: (on: boolean) => void) => { stepSubs.add(f); return () => { stepSubs.delete(f); }; };
let heldUntil = 0;
export const sizeHeld = () => Date.now() < heldUntil;
export const focusStep = () => { sizeBefore = sizer?.get() ?? 0; heldUntil = Date.now() + 600; stepSubs.forEach((f) => f(true)); };
export const closeStep = () => stepSubs.forEach((f) => f(false));

// Panels: the AI can show or hide one when the person asks, and is told what is on screen so "the middle one" means something.
type PanelCommand = { show?: string; hide?: string };
const panelSubs = new Set<(c: PanelCommand) => void>();
export const onPanelCmd = (f: (c: PanelCommand) => void) => { panelSubs.add(f); return () => { panelSubs.delete(f); }; };
export const panelCmd = (c: PanelCommand) => panelSubs.forEach((f) => f(c));
let onScreen = ''; export const setOnScreen = (t: string) => { onScreen = t; }; export const whatIsOnScreen = () => onScreen;

// Removing steps from anywhere (a step's panel, say) goes through the chart, which writes it down
const rmSubs = new Set<(ids: string[]) => void>();
export const onRemoveSteps = (f: (ids: string[]) => void) => { rmSubs.add(f); return () => { rmSubs.delete(f); }; };
export const removeStepsNow = (ids: string[]) => rmSubs.forEach((f) => f(ids));

// Whether an expert is at work right now (shown on the chart while the person waits).
let expertAt = ''; const expertSubs = new Set<() => void>();
export const setExpertBusy = (name: string) => { expertAt = name; expertSubs.forEach((f) => f()); };
export const expertBusy = () => expertAt;
export const onExpertBusy = (f: () => void) => { expertSubs.add(f); return () => { expertSubs.delete(f); }; };

// Ask the small AI how deep the planning should go (the chat panel does the asking, whether or not it is on screen).
const gateSubs = new Set<() => void>();
export const onGate = (f: () => void) => { gateSubs.add(f); return () => { gateSubs.delete(f); }; };

// Slide the chart, at the size it is, so the step that was pressed is in view (used when the panels rearrange around it).
let panner: ((dx: number, dy: number) => void) | null = null, sizer: { get(): number; set(z: number): void } | null = null, sizeBefore = 0;
export const registerPan = (f: (dx: number, dy: number) => void, z: { get(): number; set(z: number): void }) => { panner = f; sizer = z; };
export const stepIntoView = () => {
  // the chart keeps the size it had: a narrower panel shows less of it, not a smaller copy of all of it
  if (sizer && sizeBefore && sizer.get() < sizeBefore - 0.01) { sizer.set(sizeBefore); sizeBefore = 0; setTimeout(stepIntoView, 80); return; }
  const el = document.querySelector('.box.pointed'), chart = el?.closest('[data-testid="chart"]'); if (!el || !chart || !panner) return;
  const r = el.getBoundingClientRect(), c = chart.getBoundingClientRect();
  if (r.left >= c.left + 24 && r.right <= c.right - 24 && r.top >= c.top + 24 && r.bottom <= c.bottom - 96) return;
  panner(r.left + r.width / 2 - (c.left + c.width / 2), r.top + r.height / 2 - (c.top + c.height / 2));
};

// What happened the last time the chart was written back to its Archify file.
let fileNote = '';
const noteSubs = new Set<() => void>();
export const setFileNote = (t: string) => { if (t !== fileNote) { fileNote = t; noteSubs.forEach((f) => f()); } };
export const useFileNote = () => useSyncExternalStore((f) => { noteSubs.add(f); return () => noteSubs.delete(f); }, () => fileNote);

// Send a message into the chat from elsewhere (used by "Ask the AI to fill these in").
const askSubs = new Set<(t: string) => void>();
export const onAsk = (f: (t: string) => void) => { askSubs.add(f); return () => { askSubs.delete(f); }; };
let waiting = '', waitingSkill = '';
export type ChatSource = { name: string; text: string };
let waitingSource: ChatSource | undefined;
export const askChat = (t: string, skill = '', source?: ChatSource) => { waiting = t; waitingSkill = skill; waitingSource = source; askSubs.forEach((f) => f(t)); };
export const askAI = (t: string, skill = '') => { if (!chatAside()) showPanel('chat'); askChat(t, skill); };
// the chat takes the message when it is open and connected (it may still be opening when the message is sent)
export const takeAsk = (): [string, string, ChatSource?] => { const t: [string, string, ChatSource?] = [waiting, waitingSkill, waitingSource]; waiting = ''; waitingSkill = ''; waitingSource = undefined; return t; };

// A drop-down that opens near the bottom of the screen slides the chart up just enough to show all of itself.
import { useEffect } from 'react';
export const useKeepInView = (open: boolean, testid: string, pan: (dy: number) => void) => useEffect(() => {
  if (!open || isPhone()) return;
  const t = setTimeout(() => {
    const el = document.querySelector<HTMLElement>(`[data-testid="${CSS.escape(testid)}"]`); if (!el) return;
    let r = el.getBoundingClientRect();
    // the buttons in the corner of the chart sit on top of cards, so a card under them is lifted clear
    const bar = (el.closest('[data-testid="chart"]') || document).querySelector('.corner')?.getBoundingClientRect();
    const room = el.closest('[data-testid="chart"]')?.querySelector('.chart-surface')?.getBoundingClientRect(), end = room?.bottom ?? window.innerHeight, start = Math.max(64, (room?.top ?? 0) + 2);
    const floor = Math.min(end, bar && r.right > bar.left && r.left < bar.right ? bar.top - 12 : window.innerHeight - 16);
    // a card taller than the room above the tool bar scrolls inside itself
    if (isTouch() && r.height > floor - start) {
      // the card is drawn larger when the person has chosen larger text, so the room is counted in the card's own size
      const own = r.height / el.offsetHeight || 1; Object.assign(el.style, { boxSizing: 'border-box', maxHeight: `${Math.floor((floor - start) / own)}px`, overflowY: 'auto' });
      r = el.getBoundingClientRect(); if (r.height > floor - start + 1) { el.style.maxHeight = `${Math.floor(parseFloat(el.style.maxHeight) * (floor - start) / r.height)}px`; r = el.getBoundingClientRect(); }
    }
    const over = Math.min(r.bottom - floor, r.top - start);
    if (over > 4) pan(over);
  }, 60);
  return () => clearTimeout(t);
}, [open, testid]);

// The Details panel shows a step, or its blank page (the AI writing on the page switches to the page).
let pageView = false;
const pageSubs = new Set<() => void>();
export const setPageView = (v: boolean) => { if (v !== pageView) { pageView = v; pageSubs.forEach((f) => f()); } };
export const usePageView = () => useSyncExternalStore((f) => { pageSubs.add(f); return () => pageSubs.delete(f); }, () => pageView);

// Show the whole chart, from anywhere (used when the step list closes and before a picture is taken).
let fitter: (() => void) | null = null;
export const registerFit = (f: (() => void) | null) => { fitter = f; };
export const fitChart = () => fitter?.();
