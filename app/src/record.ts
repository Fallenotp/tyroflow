// The secretary's record (Noodle's pattern): one append-only log, one line per action.
// Everything the panels show is rebuilt by replaying the log. Plain code; no AI reads or writes this.
import { useSyncExternalStore } from 'react';
import { cap, api, within } from './claude-runtime';
import { startPlanning, type Planning } from './planning';
import { browserHas, browserPlace, makeLedger, newName, type Ev, type Place, type Shelf } from './ledger';
import { archiveList, keepEvent, type KeptPicture } from './archive';

export type { Ev };
export type Said = { k: string; text: string };
export type Contract = { goal?: string; grade?: string; onFail?: string; [k: string]: string | undefined };
// The questions on every handoff card. The first three are built in (the app knows what they mean); the person can hide them and add their own.
export type Field = { id: string; label: string; hint?: string; off?: boolean; gone?: boolean };
export const DEFAULT_FIELDS: Field[] = [
  { id: 'goal', label: 'What it is for', hint: 'for example: so the next step knows what to build' },
  { id: 'grade', label: 'How to tell it is good enough', hint: 'for example: every question has an answer' },
  { id: 'onFail', label: 'If it is not good enough', hint: 'for example: ask me before trying again' },
];
export const BUILT_IN = ['goal', 'grade', 'onFail'];
export type Note = { id: string; text: string; about?: string; pic?: string; link?: string; kind?: string; title?: string; checked?: boolean; missing?: number[]; sources?: { n: number; title: string; url: string; quote?: string; state: string; why?: string }[] };
export type Msg = { who: 'you' | 'ai' | 'problem'; text: string; about: string; t?: number; tokens?: any; notebook?: { file?: string } };
export type Plan = { id: string; name: string; removed?: boolean; parent?: string; box?: string; from?: string };
export type State = { papers: Record<string, Record<string, string>>;
  plans: Plan[];
  current: string;
  undone: any[];
  edits: Record<string, { name?: string; short?: string; about?: string; how?: string; watch?: string; proof?: string; detail?: string; shape?: string; kind?: string; area?: string; status?: string; owner?: string; days?: string; priority?: string; start?: string; due?: string }>;
  words: Record<string, string>;
  fields: Field[];
  panelNames: Record<string, string>;
  panelText: Record<string, string>;
  chat: Msg[];
  ops: any[];
  opKeys: string[];
  undoneKeys: string[];
  undoneBy: string[];   // the names of the undos that took them
  checks: Record<string, { id: string; text: string; done: boolean }[]>;
  session: string | null;
  sessionAt: number;
  contracts: Record<string, Contract>;
  pins: Record<string, string[]>;
  pinKeys: Record<string, string[]>;   // the names of the changes that put them there
  notes: Note[];
  said: Record<string, Said[]>;   // the dictated words that were added to a page or to a step's details
  pointer: { kind: 'box' | 'line' | 'text'; id: string; label: string } | null;
  planning: Record<string, Planning>;   // where each plan is on the planning path, by the plan's top-level id
  switches: Record<string, boolean>;    // extra checks the person has switched on
  rewinds: { k: string; before: string; t: number }[];
};
const KEY = 'flowchart.log';
// Dictated words go behind whatever is there, on every device and whenever they arrive: they are added, never written over something.
export const after = (was: string | undefined, said: string) => (was?.trim() ? `${was.replace(/\s+$/, '')} ${said}` : said);
// The AI writes the changes, so one can be anything. What cannot be drawn is not written down, and where it was, it counts as a change that does nothing (an Undo of it is an Undo of nothing).
const PORT = /^(in|out)-(left|right|top|bottom)$/;
const ID = ['id', 'after', 'from', 'to'], TEXT = ['name', 'short', 'about', 'proof', 'words', 'area', 'kind', 'shape', 'role', 'by', 'fromPort', 'toPort'];
const plain = (o: any) => Object.fromEntries(Object.entries(o).flatMap(([k, v]) => (!ID.includes(k) && !TEXT.includes(k)) || typeof v === 'string' ? [[k, v]] : typeof v === 'number' ? [[k, String(v)]] : []).filter(([k, v]) => !/Port$/.test(k as string) || PORT.test(v as string))) as any;
export const readOp = (given: any) => {
  if (!given || typeof given !== 'object' || typeof given.op !== 'string') return null;
  const op = plain(given), moves = (Array.isArray(op.moves) ? op.moves : []).filter((m: any) => m && typeof m === 'object' && [m.x, m.y].every((v) => Number.isFinite(v) && Math.abs(v) < 1e6)).map(plain).filter((m: any) => m.id && m.id !== 'root');
  if (ID.some((k) => op[k] === 'root')) return null;   // the chart engine's own name for the chart itself
  if (op.op === 'move') return moves.length ? { ...op, moves } : null;
  return op.op === 'add_line' ? (op.from && op.to ? op : null) : op.id ? op : null;
};
// A text that was typed is saved whole. Words dictated on another device that it did not know of (heard: those it did) are put behind it.
const unheard = (said: Said[] = [], e: Ev) => (Array.isArray(e.heard) ? said.filter((x) => !e.heard.includes(x.k)).map((x) => x.text) : []);
const empty = (): State => ({ said: {}, papers: {}, plans: [{ id: 'first', name: 'Sample plan' }], current: 'first', undone: [], opKeys: [], undoneKeys: [], undoneBy: [], checks: {}, edits: {}, words: {}, fields: DEFAULT_FIELDS, panelNames: {}, panelText: {}, ops: [], chat: [], session: null, sessionAt: 0, contracts: {}, pins: {}, pinKeys: {}, notes: [], pointer: null, rewinds: [], planning: {}, switches: {} });

// A copied plan starts with everything its original had at the moment of copying, then goes its own way.
// Going back in History hides everything after a point; nothing is erased, so it can be brought back.
// Both are worked out here: which recorded actions count for the open plan.
// A copy names what counted in its original when it was made (has), what that one had from its own original included. So nothing that comes
// to the original later, from a device that was away or by going back and forth in its history, touches the copy. Copies that the versions
// before made have no names: they go by the place in the record, as they always did.
// The names that a copy or a going back carries. A long list comes in parts (plan.more); it counts only when all of it is here, so nobody ever works with half of it.
const PART = 5000;
const lists = (events: Ev[]) => {
  const all = new Map<string, Set<string>>(), many = new Map<string, number>();
  for (const e of events) { const names = e.type === 'plan.new' ? e.has : e.type === 'rewind' ? e.hid : null; if (Array.isArray(names)) { all.set(e.k, new Set(names)); many.set(e.k, e.many ?? names.length); } }
  for (const e of events) if (e.type === 'plan.more' && Array.isArray(e.names)) e.names.forEach((k: string) => all.get(e.of)?.add(k));
  return { of: (k: string) => all.get(k), half: (k: string) => all.has(k) && all.get(k)!.size < many.get(k)! };
};
const inParts = (names: string[]) => Array.from({ length: Math.max(0, Math.ceil(names.length / PART) - 1) }, (_, i) => names.slice((i + 1) * PART, (i + 2) * PART));
type Scope = { counts: (e: Ev, i: number) => boolean; mine: (e: Ev, i: number) => boolean; rewinds: { k: string; before: string; t: number }[] };
function scope(events: Ev[], current: string): Scope {
  const born: Record<string, { from: string; at: number; has?: Set<string> }> = {};
  const names = lists(events);
  events.forEach((e, i) => { if (e.type === 'plan.new' && e.from && !names.half(e.k)) born[e.id] = { from: e.from, at: i, has: names.of(e.k) }; });
  const chain: { plan: string; upto: number }[] = [{ plan: current, upto: Infinity }]; let settled: { from: string; at: number; has?: Set<string> } | undefined;
  for (let p = current, guard = 0; born[p] && guard < 50; guard++) { if (born[p].has) { settled = born[p]; break; } chain.push({ plan: born[p].from, upto: born[p].at }); p = born[p].from; }
  const mineAt = (e: Ev, i: number) => chain.some((c) => (e.plan || 'first') === c.plan && i < c.upto) || (!!settled && !e.type.startsWith('plan.') && settled.has!.has(e.k));
  const off = new Set(events.filter((e) => e.type === 'rewind.off').map((e) => e.k0));
  const hidden = new Set<number>(); const rewinds: { k: string; before: string; t: number }[] = [];
  events.forEach((e, i) => {
    if (e.type !== 'rewind' || !mineAt(e, i) || off.has(e.k) || names.half(e.k)) return;
    // It names what its maker saw and took back: only that is hidden, also when the point it went back to is not here. The versions before named only the point.
    // (One that went back to a change without a name could not name it: it meant the first of those.)
    const hid = names.of(e.k), start = hid ? 0 : events.findIndex((x) => (e.before == null ? String(x.k).startsWith('old/') : x.k === e.before)); if (start < 0) return;
    for (let n = start; n < (hid ? events.length : i); n++) { const x = events[n]; if (mineAt(x, n) && !KEEP.has(x.type) && (!hid || hid.has(x.k))) hidden.add(n); }
    rewinds.push({ k: e.k, before: e.before, t: e.t });
  });
  return { counts: (e: Ev, i: number) => mineAt(e, i) && !hidden.has(i), mine: mineAt, rewinds };   // mine: of this plan, also when a going back hides it now
}
// What a copy carries: the names of everything that counts in its original now.
export const copyOf = (events: Ev[], from: string): string[] => {
  const sc = scope(events, from); return events.filter((e, i) => !e.type.startsWith('plan.') && !e.type.startsWith('rewind') && sc.counts(e, i)).map((e) => e.k as string);
};
// going back never takes away the conversation or the going-back itself
const KEEP = new Set(['chat.msg', 'chat.session', 'point', 'rewind', 'rewind.off']);

export function replay(events: Ev[], plan?: string): State {
  // which plans exist, and which one is open (or asked for by name, open or not)
  const plans: Plan[] = [{ id: 'first', name: 'Sample plan' }];
  let current = 'first';
  const names = lists(events);
  for (const e of events) {
    if (e.type === 'plan.new' && names.half(e.k)) continue;   // a copy is there as soon as it is whole
    if (e.type === 'plan.new') { if (plans.some((p) => p.id === e.id)) { current = e.id; continue; } plans.push({ id: e.id, name: e.name || 'New plan', parent: e.parent, box: e.box, from: e.from }); current = e.id; }
    else if (e.type === 'plan.open') { if (plans.some((p) => p.id === e.id && !p.removed)) current = e.id; }
    else if (e.type === 'plan.rename') { const p = plans.find((x) => x.id === e.id); if (p) p.name = e.name; }
    else if (e.type === 'plan.restore') { const p = plans.find((x) => x.id === e.id); if (p) { p.removed = false; current = e.id; } }
    else if (e.type === 'plan.remove') {
      const p = plans.find((x) => x.id === e.id); if (p) p.removed = true;
      if (current === e.id) current = (plans.find((x) => !x.removed) || plans[0]).id;
    }
  }
  if (plan) current = plan;
  const s = empty(); s.plans = plans; s.current = current;
  // panel names are the same whichever plan is open
  for (const e of events) if (e.type === 'fields.set' && Array.isArray(e.fields)) s.fields = e.fields;
  for (const e of events) if (e.type === 'panel.name') { if (e.name) s.panelNames[e.id] = e.name; else delete s.panelNames[e.id]; }
  // the planning path belongs to a whole plan (not to the steps inside one step), and the extra-check switches to the person
  // Spec Kit's documents belong to a whole plan too
  for (const e of events) if (e.type === 'paper.set' && e.plan && e.name) { const d = (s.papers[e.plan] ??= {}); if (e.text) d[e.name] = String(e.text); else delete d[e.name]; }
  for (const e of events) {
    if (e.type === 'planning.switch') s.switches[e.id] = !!e.on;
    else if (e.type.startsWith('planning.') && e.plan) {
      const p = (s.planning[e.plan] ??= startPlanning());
      if (e.type === 'planning.step') { p.step = Math.max(1, Math.min(19, Number(e.step) || 1)); p.hold = undefined; if (p.step <= 3) p.agreed = false; }
      else if (e.type === 'planning.agree') p.agreed = !!e.yes;
      else if (e.type === 'planning.hold') p.hold = String(e.kit || '');
      else if (e.type === 'planning.short') p.short = !!e.short;
      else if (e.type === 'planning.offer') { if (!p.offered[e.id]) p.offered[e.id] = 'asked'; }
      else if (e.type === 'planning.answer') p.offered[e.id] = e.yes ? 'yes' : 'no';
      else if (e.type === 'planning.gate') p.gated = true;
      else if (e.type === 'planning.started') p.started = { ok: !!e.ok, line: String(e.line || '').slice(0, 400) };
      else if (e.type === 'planning.review') (p.review ??= {})[`${Number(e.step)}:${String(e.kind)}`] = { yes: !!e.yes, verdict: String(e.verdict || ''), why: String(e.why || '').slice(0, 240), by: String(e.by || '').slice(0, 80) };
      else if (e.type === 'planning.expert') (p.expert ??= {})[Number(e.step)] = { yes: !!e.yes, why: String(e.why || '').slice(0, 240) };
    }
  }
  // everything else belongs to one plan; only the open plan's actions are replayed
  const sc = scope(events, current); s.rewinds = sc.rewinds; const took = new Map<string, string>(), outBy = new Map<string, string>(), taken = new Map<string, any>(), place = new Map<string, number>();   // what was undone, by its name, and where every change stood
  for (let i = 0; i < events.length; i++) {
    const e = events[i];
    if (e.type.startsWith('plan.') || !sc.counts(e, i)) continue;
    if (e.type === 'contract.set') (s.contracts[e.line] ??= {})[e.field as keyof Contract] = e.value;
    else if (e.type === 'pin.add') { (s.pins[e.box] ??= []).push(e.text); (s.pinKeys[e.box] ??= []).push(e.k); }
    else if (e.type === 'pin.remove') { const at = e.of ? (s.pinKeys[e.box] ?? []).indexOf(e.of) : e.index; if (!e.of || at >= 0) { s.pins[e.box]?.splice(at, 1); s.pinKeys[e.box]?.splice(at, 1); } }   // of: the pin that is meant
    else if (e.type === 'note.add') s.notes.push({ id: e.id, text: e.text, about: e.about, pic: e.pic, link: e.link, kind: e.kind, title: e.title, sources: e.sources, checked: e.checked, missing: e.missing, ...(e.kind === 'review' ? { step: e.step, issues: e.issues, verdict: e.verdict, why: e.why, by: e.by } : {}), ...(e.kind === 'field' ? { step: e.step, items: e.items, source: e.source, by: e.by } : {}) } as any);
    else if (e.type === 'note.edit') { const n = s.notes.find((x) => x.id === e.id); if (n) n.text = e.text; }
    else if (e.type === 'note.remove') s.notes = s.notes.filter((x) => x.id !== e.id);
    else if (e.type === 'chart.op') { place.set(e.k, i); s.ops.push(readOp(e.op) ?? { op: 'nothing' }); s.opKeys.push(e.k); s.undone = []; s.undoneKeys = []; s.undoneBy = []; }
    else if (e.type === 'chart.undo') { const at = e.of ? s.opKeys.indexOf(e.of) : s.ops.length - 1; if (at >= 0) { const [o] = s.ops.splice(at, 1), [k] = s.opKeys.splice(at, 1); s.undone.push(o); s.undoneKeys.push(k); s.undoneBy.push(e.k); taken.set(k, o); took.set(e.k, k); outBy.set(k, e.k); } }   // of: the change it takes back
    else if (e.type === 'chart.redo') {   // back: the undo that it takes back; whatever that one took returns to where it stood, unless another undo keeps it out by now
      const of = e.back ? took.get(e.back) : s.undoneKeys.at(-1), at = e.back ? s.undoneBy.lastIndexOf(e.back) : s.undone.length - 1, o = e.back ? (of && outBy.get(of) === e.back ? taken.get(of) : null) : s.undone.at(-1);
      if (o) { outBy.delete(of!); const next = e.back ? s.opKeys.findIndex((k) => place.get(k)! > place.get(of!)!) : -1, to = next < 0 ? s.ops.length : next; s.ops.splice(to, 0, o); s.opKeys.splice(to, 0, of!); if (at >= 0) { s.undone.splice(at, 1); s.undoneKeys.splice(at, 1); s.undoneBy.splice(at, 1); } }
    }
    else if (e.type === 'check.add') (s.checks[e.box] ??= []).push({ id: e.id, text: e.text, done: false })
    else if (e.type === 'check.toggle') { for (const l of Object.values(s.checks)) { const c = l.find((x) => x.id === e.id); if (c) c.done = typeof e.done === 'boolean' ? e.done : !c.done; } }
    else if (e.type === 'check.remove') { for (const b of Object.keys(s.checks)) s.checks[b] = s.checks[b].filter((x) => x.id !== e.id); }
    else if (e.type === 'panel.text') { s.panelText[e.id] = e.said ? after(s.panelText[e.id], e.said) : unheard(s.said[`page:${e.id}`], e).reduce(after, e.text); if (e.said) (s.said[`page:${e.id}`] ??= []).push({ k: e.k, text: e.said }); }
    else if (e.type === 'line.edit') s.words[e.line] = e.label;
    else if (e.type === 'box.edit') s.edits[e.box] = { ...(s.edits[e.box] || {}), ...e.fields, ...(e.said ? { detail: after(s.edits[e.box]?.detail ?? e.base, e.said) } : e.heard ? { detail: unheard(s.said[`step:${e.box}`], e).reduce(after, e.fields.detail) } : {}) }, e.said && (s.said[`step:${e.box}`] ??= []).push({ k: e.k, text: e.said });
    else if (e.type === 'chat.msg') s.chat.push({ who: e.who, text: e.text, about: e.about, t: e.t, tokens: e.tokens, by: e.by, pic: e.pic, doc: e.doc, notebook: e.notebook } as any);
    else if (e.type === 'chat.session') { s.session = e.id; s.sessionAt = e.t; }
    else if (e.type === 'point') s.pointer = e.id ? { kind: e.kind, id: e.id, label: e.label } : null;
  }
  return s;
}

// a box's own words can be changed by the person; those changes sit on top of what the chart holds
export const withEdits = (surface: any, edits: Record<string, any>, words: Record<string, string> = {}) => ({
  ...surface,
  edges: (surface.edges || []).map((x: any) => (words[x.data?.id] != null ? { ...x, data: { ...x.data, label: words[x.data.id] } } : x)),
  nodes: (surface.nodes || []).map((n: any) => {
    const e = edits[n.id]; if (!e) return n;
    return { ...n, data: { ...n.data, label: e.name ?? n.data?.label, sublabel: e.short ?? n.data?.sublabel, explanation: e.about ?? n.data?.explanation, how: e.how ?? n.data?.how, watch: e.watch ?? n.data?.watch, proof: e.proof ?? n.data?.proof, detail: e.detail ?? n.data?.detail, shape: e.shape ?? n.data?.shape, status: e.status ?? n.data?.status, owner: e.owner ?? n.data?.owner, days: e.days ?? n.data?.days, priority: e.priority ?? n.data?.priority, start: e.start ?? n.data?.start, due: e.due ?? n.data?.due, kind: e.kind ?? n.data?.kind, lane: e.area !== undefined ? (e.area || undefined) : n.data?.lane } };
  }),
});

let events: Ev[] = [];   // what is shown: the ledger's list, except for what arrives while a hand holds something
let state = replay(events);
const subs = new Set<() => void>();
const publish = () => { state = replay(events); subs.forEach((f) => f()); };
const rid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
// What is new gets its name here, never from the clock alone: two devices can make something in the same moment, and a clock can say the same twice.
export const newId = (kind: string) => kind + rid();

// Entries from elsewhere (another device, plans beside the app) can replace the whole chart. That never happens under the
// hand: while a finger or the mouse holds something, and a moment after, what arrives is left alone and fetched again later.
// The record itself never waits, so nothing the person does is held up or lost.
const down = new Map<number, string>(); let ended = -500;
const tick = () => performance.now();   // the clock on the wall can jump back an hour; this one only measures
if (typeof window !== 'undefined') {
  const DRAG = -1;   // the browser's own mouse drag: it cancels the pointer at its start and ends with dragend, or with mouseup when the chart library takes it over
  const on = (names: string[], f: (e: any) => void) => names.forEach((n) => window.addEventListener(n, f, true));
  const letGo = (id: number) => { if (down.delete(id)) ended = tick(); };
  on(['pointerdown'], (e) => { if (e.isPrimary) down.forEach((kind, id) => { if (kind === e.pointerType || id === DRAG) down.delete(id); }); down.set(e.pointerId, e.pointerType); });   // a new first finger: the fingers held before are gone
  on(['dragstart'], () => down.set(DRAG, ''));
  on(['pointermove'], (e) => { if (e.buttons) down.set(e.pointerId, e.pointerType); else { letGo(e.pointerId); letGo(DRAG); } });   // no button: it let go outside the window
  // the browser says itself when it loses a finger or a pen; a step that takes the pointer over loses and gets it in one go
  on(['pointerup', 'pointercancel', 'lostpointercapture'], (e) => letGo(e.pointerId)); on(['gotpointercapture'], (e) => down.set(e.pointerId, e.pointerType));
  on(['dragend', 'drop', 'mouseup'], (e) => { letGo(DRAG); if (e.type === 'mouseup' && !e.buttons) down.forEach((kind, id) => { if (kind === 'mouse') letGo(id); }); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) down.clear(); });
}
// half a second after letting go still counts, for what the drag has to write down
const held = () => down.size > 0 || tick() - ended < 500;
// for what would move the picture under the hand
export const whenReleased = async () => { while (down.size) await new Promise((ok) => setTimeout(ok, 50)); };
const handFree = async () => { while (held()) await new Promise((ok) => setTimeout(ok, 100)); };

// --- saving: ledger.ts does all of it, the same way wherever the record lives (docs/saving.md)
const shelf: Shelf = {
  names: () => { try { return Object.keys(localStorage); } catch { return []; } }, get: (n) => { try { return localStorage.getItem(n); } catch { return null; } },
  put: (n, text) => localStorage.setItem(n, text), drop: (n) => localStorage.removeItem(n),
};
const told = new Set<() => void>(); let trouble = { waiting: 0, refused: 0, unkept: 0, damaged: 0 }, damaged = 0;   // damaged: lines of the helper's file that nobody can read
const ledger = makeLedger({ shelf, now: () => Date.now(), tick, wait: (ms) => new Promise((ok) => setTimeout(ok, ms)), changed: () => { look(); catchUp(); } });
const look = () => { const now = { ...ledger.trouble(), damaged }; if (JSON.stringify(now) !== JSON.stringify(trouble)) { trouble = now; told.forEach((f) => f()); } };
export const useTrouble = () => useSyncExternalStore((f) => { told.add(f); return () => { told.delete(f); }; }, () => trouble);
let behind = false;   // something arrived while a hand held the chart
let shown = -1;   // what of the ledger's news is on the screen
const show = () => { shown = ledger.news(); events = ledger.list(); publish(); };
const catchUp = () => { if (shown !== ledger.news()) void arrived(); };   // whatever is new, however it came: from the helper, from another tab, or made while a hand held the chart
const arrived = async () => { if (behind) return; if (held()) { behind = true; await handFree(); behind = false; } show(); };
events = ledger.list(); state = replay(events);

// 1) inside Claude: Claude's store, private to the person, the same on every device they sign in on. Every open page of the app writes pages
// of the log that carry its own name, and puts them together from what it wrote itself, so nobody ever writes over somebody else.
const PAGE = 150;
const claudePlace = (set: (id: string, changes: Ev[]) => Promise<unknown>, name: string): Place => {
  let n = 0, page: Ev[] = [];
  return { many: true, add: async (changes) => {
    const batch = changes.slice(0, PAGE - page.length), next = [...page, ...batch], turn = () => { n += 1; page = []; };
    const over = new Promise((_ok, no) => setTimeout(() => no(new Error('no answer')), 30000));
    try { await Promise.race([set(`log-${name}-${String(n).padStart(4, '0')}`, next), over]); } catch (x) { turn(); throw x; }   // nobody knows whether it arrived: that page is never written again
    page = next; if (page.length >= PAGE) turn(); return { saved: batch.map((e) => e.k) };
  } };
};
const device = () => { let d = shelf.get('tyroflow.device'); if (!d) { d = rid(); try { shelf.put('tyroflow.device', d); } catch {} } return d; };
async function startClaude() {
  const [db, user] = await Promise.all([cap('db'), cap('user')]);
  if (!db || !user) return false;
  let id: string | null = null;
  try { id = await user.id(); } catch {}
  if (!id) return false;
  db.collection(`data/users/${id}`).onSnapshot((snap: any) => {
    const all: Ev[] = []; [...snap.docs].sort((a: any, b: any) => (String(a.id) < String(b.id) ? -1 : 1)).forEach((d: any) => { if (String(d.id).startsWith('log-')) all.push(...(((d.data() || {}).events || []) as Ev[])); });
    ledger.hear(all, false); if (!ledger.known()) ledger.lives(claudePlace((page, changes) => db.doc(`data/users/${id}/${page}`).set({ events: changes }), `${device()}-${rid()}`)); void arrived();
  }, () => {});
  return true;
}

// 2) opened from the helper on their computer: one file there, shared by devices that can reach it. One change at a time, in their order.
const MOST = 1024 * 1024;   // the helper takes no more for one change
const helperPlace = (): Place => {
  let failed = false;
  return { add: async ([e]) => {
    const body = JSON.stringify(e), size = new Blob([body]).size; if (size > MOST) return { saved: [], refused: [e.k] };
    try {   // keepalive: the browser finishes it even as the page goes away, but it takes only 64 KB, of everything that is under way together
      const r = await api('/api/log', { method: 'POST', body, keepalive: !failed && size < 60000, signal: within(20000) });
      if (r.status === 400 || r.status === 413) return { saved: [], refused: [e.k] }; if (!r.ok) throw new Error('not now');
      const said = await r.json(); if (said?.ok !== true || (said.k !== undefined && said.k !== e.k)) throw new Error('it does not say that it has it');
      failed = false; return { saved: [e.k] };
    } catch (x) { failed = true; throw x; }
  } };
};
// 3) neither: this browser, and only when it is sure that nobody is there: the address does not exist, or a page comes back instead of a record.
// Everything else (no answer, a fault, the passcode, half an answer) is a helper that cannot speak just now: then it is asked again.
const alone = () => { if (ledger.known()) return; const hear = () => { ledger.hear(browserHas(shelf, KEY)); void arrived(); }; ledger.lives(browserPlace(shelf)); hear(); window.addEventListener('storage', hear); setInterval(hear, 5000); };
let pulling = false;
async function pull() {
  if (pulling) return; pulling = true;
  try {
    const r = await api('/api/log', { signal: within(20000) }); if (r.status === 404) return alone(); if (!r.ok) return;
    damaged = Number(r.headers?.get?.('x-damaged')) || 0; const text = await r.text(); if (/^\s*</.test(text)) return alone();
    const got: Ev[] = text.split('\n').filter(Boolean).map((l) => JSON.parse(l));
    ledger.hear(got); if (!ledger.known()) ledger.lives(helperPlace()); void arrived();
  } catch {} finally { pulling = false; }
}

// --- plans shipped beside the app
// If a file named plans-extra.json sits next to the page, the plans in it are added to this person's record, once each.
// It is how a ready-made plan (a map of a system, say) is handed to someone without them rebuilding it by hand.
async function addShipped() {
  try {
    const r = await fetch('./plans-extra.json', { cache: 'no-store' }); if (!r.ok) return;
    const packs = await r.json() as Record<string, Ev[]>;
    while (!ledger.known()) await new Promise((ok) => setTimeout(ok, 500));   // wait for what is already saved
    await handFree();
    const was = state.current, known = ledger.list(), names = new Set(known.map((e) => e.k));   // also what has arrived and is not shown yet
    for (const [id, evs] of Object.entries(packs)) {
      if (!Array.isArray(evs)) continue;
      // Every entry has the same name, time and plan on every device, worked out from the file alone: two that add a plan at the same moment add
      // it once, and what is missing of one that was cut off is added later, in its own place.
      const own = `pack/${encodeURIComponent(id)}/`, name = (i: number) => own + String(i).padStart(5, '0'), named = new Map(evs.map((e, i) => [e.k, name(i)])), its = (k: any) => named.get(k) ?? k;
      if (known.some((e) => (e.type === 'pack.added' || e.type === 'plan.new') && e.id === id && !String(e.k).startsWith(own))) continue;   // added by a version before, with other names
      let plan: string | undefined, time = 0;
      evs.forEach((e, i) => {
        const { type, t, k, ...rest } = e as any; time = Math.max(time + 1, Number(t) || 0); if (typeof type !== 'string') return;
        if (type === 'plan.new' || type === 'plan.open') plan = rest.id;
        if (names.has(name(i))) return;
        if (Array.isArray(rest.heard)) rest.heard = rest.heard.map(its); if (rest.before) rest.before = its(rest.before); if (rest.k0) rest.k0 = its(rest.k0);
        log(type, rest, rest.plan ?? plan ?? id, name(i), false, time);
      });
      if (!names.has(`${own}end`)) log('pack.added', { id }, plan ?? id, `${own}end`, false, time + 1);   // a pack can also add to a plan that is already there (its handoffs, say)
    }
    if (was && was !== state.current) log('plan.open', { id: was });   // stay on the plan the person was on
  } catch {}
}

(async () => {
  // also where the browser gives no storage at all: then the shelf says that it has no room
  (setInterval(() => { ledger.wake(); look(); catchUp(); }, 2500) as any).unref?.(); if (typeof window !== 'undefined') window.addEventListener('storage', () => { ledger.wake(); catchUp(); });
  if (typeof fetch !== 'undefined') setTimeout(addShipped, 1500);
  if (await startClaude()) return;
  if (typeof fetch === 'undefined') return;
  await pull();
  setInterval(async () => {
    if (!ledger.known()) return pull();   // also while something is held: what arrives waits on the screen only
    try { const { count } = await api('/api/log/count', { signal: within(20000) }).then((x) => x.json()); if (Number.isInteger(count) && count !== ledger.size()) await pull(); } catch {}
  }, 2500);
})();

// late: an answer that the person waited for. It is saved at once, and shown when no hand holds the chart.
export function log(type: string, data: Record<string, any> = {}, plan = state.current, name = newName(), late = false, t?: number) {
  const ev: Ev = { t: t ?? 0, k: name, type, ...data };
  if (!type.startsWith('plan.')) ev.plan = /^(paper|planning)\./.test(type) && data.plan ? data.plan : plan;   // papers and the planning path belong to the whole plan, also when an inner chart is open
  // a copy, except one that is shipped beside the app: that one says the same on every device
  let parts: string[][] = []; const carry = (as: 'has' | 'hid', names: string[]) => { ev[as] = names.slice(0, PART); ev.many = names.length; parts = inParts(names); };
  if (type === 'plan.new' && data.from && t === undefined) carry('has', copyOf(events, data.from));
  // An undo, a redo and going back concern what their maker saw, so they name it.
  if (t === undefined && (type === 'chart.undo' || type === 'chart.redo')) { const at = plan === state.current ? state : replay(events, plan), its = (type === 'chart.undo' ? at.opKeys : at.undoneBy).at(-1); if (its) ev[type === 'chart.undo' ? 'of' : 'back'] = its; }
  // the same for a pin that is taken off, and for a tick: it says what it makes of the item, so two people who tick it do not undo each other
  if (t === undefined && type === 'pin.remove') { const of = (plan === state.current ? state : replay(events, plan)).pinKeys[data.box]?.at(data.index); if (of) ev.of = of; }
  if (t === undefined && type === 'check.toggle') { const c = Object.values((plan === state.current ? state : replay(events, plan)).checks).flat().find((x) => x.id === data.id); if (c) ev.done = !c.done; }
  if (t === undefined && type === 'rewind') { const start = events.findIndex((e) => e.k === data.before), sc = scope(events, plan), hid = events.filter((e, i) => i >= start && !e.type.startsWith('plan.') && !KEEP.has(e.type) && sc.mine(e, i)).map((e) => e.k as string); if (start >= 0) carry('hid', hid); }   // also what another going back hides already: that one can be taken back by itself
  ledger.add(ev, t !== undefined); if (late) void arrived(); else if (behind || held()) { events = [...events, ev]; publish(); } else show(); look();
  parts.forEach((names) => log('plan.more', { of: name, names }));
  return ev.k as string;
}

export function logKeptPicture(picture: Omit<KeptPicture, 'type'>) {
  const event = keepEvent(picture);
  if (!event) return;
  const { type, plan, ...recipe } = event;
  log(type, recipe, plan);
}

export const keptPictures = () => archiveList(events, state.current);

// A field still being typed in is saved when the page is closed, reloaded or put in the background: leaving the field is what
// saves it, so the field is made to lose focus, and the save is sent in a way the browser finishes even as the page goes away.
if (typeof window !== 'undefined') {
  const leave = () => { const el = document.activeElement as HTMLElement | null; if (el && /^(INPUT|TEXTAREA)$/.test(el.tagName) && !el.classList.contains('chat-input')) el.blur(); };
  window.addEventListener('pagehide', leave); window.addEventListener('beforeunload', leave);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') leave(); });
}
export const subscribe = (f: () => void) => { subs.add(f); return () => subs.delete(f); };
export const useRecord = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => state);
export const currentState = () => state;
// What waits for an answer reads and writes in the plan in which it was asked, also when another plan is open by the time the answer comes.
export const inPlan = (plan = state.current) => {
  const open = () => state.current === plan;
  // for what changes the picture: not while a hand holds the chart, and only if this plan is still the open one then
  const soon = (f: () => void) => { if (!held()) { if (open()) f(); } else void handFree().then(() => { if (open()) f(); }); };
  return { open, soon, log: (type: string, data: Record<string, any> = {}) => log(type, data, plan, newName(), true), currentState: () => (open() && !behind ? state : replay(ledger.list(), plan)) };
};
// everything that has happened in the open plan, oldest first (for the History list)
export const currentEvents = () => { const sc = scope(events, state.current); return events.filter((e, i) => !e.type.startsWith('plan.') && e.type !== 'panel.name' && e.type !== 'fields.set' && (e.type === 'rewind' ? (e.plan || 'first') === state.current && state.rewinds.some((r) => r.k === e.k) : sc.counts(e, i))); };

// does this plan begin from the sample chart? (the sample itself, or a copy of it, or a copy of a copy)
// The plan as it stood just before one moment in its history (used to show a small picture of the chart at that point).
export const stateBefore = (k: string): State | null => {
  const i = events.findIndex((e) => e.k === k); if (i < 0) return null;
  // which plans there are, and what a copy began with, counts also when it was written down after that moment
  return replay(events.filter((e, n) => n < i || e.type.startsWith('plan.')), state.current);
};
export const startsFromSample = (id: string): boolean => { let p = state.plans.find((x) => x.id === id); for (let g = 0; p?.from && g < 50; g++) p = state.plans.find((x) => x.id === p!.from); return (p?.id ?? id) === 'first'; };

// The top-level plan a plan belongs to (a step's own inner steps are plans too; the planning path is kept on the outermost one).
export const topOf = (s: State, id = s.current): string => { const p = s.plans.find((x) => x.id === id); return p?.parent ? topOf(s, p.parent) : id; };
export const papersOf = (s: State): Record<string, string> => s.papers[topOf(s)] || {};
export const planningOf = (s: State): Planning => s.planning[topOf(s)] || startPlanning();
