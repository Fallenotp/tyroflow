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
export const isPhone = () => typeof window !== 'undefined' && window.innerWidth < 700;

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
const panelSubs = new Set<(c: { show?: string; hide?: string }) => void>();
export const onPanelCmd = (f: (c: { show?: string; hide?: string }) => void) => { panelSubs.add(f); return () => { panelSubs.delete(f); }; };
export const panelCmd = (c: { show?: string; hide?: string }) => panelSubs.forEach((f) => f(c));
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
export const askGate = () => gateSubs.forEach((f) => f());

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
    const r = el.getBoundingClientRect();
    // the buttons in the corner of the chart sit on top of cards, so a card under them is lifted clear
    const bar = (el.closest('[data-testid="chart"]') || document).querySelector('.corner')?.getBoundingClientRect();
    const floor = bar && r.right > bar.left && r.left < bar.right ? bar.top - 12 : window.innerHeight - 16;
    const over = Math.min(r.bottom - floor, r.top - 64);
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
