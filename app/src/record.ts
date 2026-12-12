// The secretary's record (Noodle's pattern): one append-only log, one line per action.
// Everything the panels show is rebuilt by replaying the log. Plain code; no AI reads or writes this.
import { useSyncExternalStore } from 'react';
import { cap, api } from './claude-runtime';
import { findingKey, type ReviewFinding } from './reviewer.js';
import { startPlanning, type Planning, type ShortChoices } from './planning';

export type Ev = { t: number; type: string; [k: string]: any };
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
  checks: Record<string, { id: string; text: string; done: boolean }[]>;
  session: string | null;
  sessionAt: number;
  contracts: Record<string, Contract>;
  pins: Record<string, string[]>;
  notes: Note[];
  pointer: { kind: 'box' | 'line' | 'text'; id: string; label: string } | null;
  planning: Record<string, Planning>;   // where each plan is on the planning path, by the plan's top-level id
  switches: Record<string, boolean>;    // extra checks the person has switched on
  rewinds: { k: string; before: string; t: number }[];
};
const KEY = 'flowchart.log';
const empty = (): State => ({ papers: {}, plans: [{ id: 'first', name: 'Sample plan' }], current: 'first', undone: [], opKeys: [], undoneKeys: [], checks: {}, edits: {}, words: {}, fields: DEFAULT_FIELDS, panelNames: {}, panelText: {}, ops: [], chat: [], session: null, sessionAt: 0, contracts: {}, pins: {}, notes: [], pointer: null, rewinds: [], planning: {}, switches: {} });

// A copied plan starts with everything its original had at the moment of copying, then goes its own way.
// Going back in History hides everything after a point; nothing is erased, so it can be brought back.
// Both are worked out here: which recorded actions count for the open plan.
function scope(events: Ev[], current: string) {
  const born: Record<string, { from: string; at: number }> = {};
  events.forEach((e, i) => { if (e.type === 'plan.new' && e.from) born[e.id] = { from: e.from, at: i }; });
  const chain: { plan: string; upto: number }[] = [{ plan: current, upto: Infinity }];
  for (let p = current, guard = 0; born[p] && guard < 50; guard++) { chain.push({ plan: born[p].from, upto: born[p].at }); p = born[p].from; }
  const mineAt = (e: Ev, i: number) => chain.some((c) => (e.plan || 'first') === c.plan && i < c.upto);
  const off = new Set(events.filter((e) => e.type === 'rewind.off').map((e) => e.k0));
  const hidden = new Set<number>(); const rewinds: { k: string; before: string; t: number }[] = [];
  events.forEach((e, i) => {
    if (e.type !== 'rewind' || !mineAt(e, i) || off.has(e.k)) return;
    const start = events.findIndex((x) => x.k === e.before); if (start < 0) return;
    for (let n = start; n < i; n++) { const x = events[n]; if (mineAt(x, n) && !KEEP.has(x.type)) hidden.add(n); }
    rewinds.push({ k: e.k, before: e.before, t: e.t });
  });
  return { counts: (e: Ev, i: number) => mineAt(e, i) && !hidden.has(i), rewinds };
}
// going back never takes away the conversation or the going-back itself
const KEEP = new Set(['chat.msg', 'chat.session', 'point', 'rewind', 'rewind.off']);

export function replay(events: Ev[]): State {
  // which plans exist and which one is open
  const plans: Plan[] = [{ id: 'first', name: 'Sample plan' }];
  let current = 'first';
  for (const e of events) {
    if (e.type === 'plan.new') { if (plans.some((p) => p.id === e.id)) { current = e.id; continue; } plans.push({ id: e.id, name: e.name || 'New plan', parent: e.parent, box: e.box, from: e.from }); current = e.id; }
    else if (e.type === 'plan.open') { if (plans.some((p) => p.id === e.id && !p.removed)) current = e.id; }
    else if (e.type === 'plan.rename') { const p = plans.find((x) => x.id === e.id); if (p) p.name = e.name; }
    else if (e.type === 'plan.restore') { const p = plans.find((x) => x.id === e.id); if (p) { p.removed = false; current = e.id; } }
    else if (e.type === 'plan.remove') {
      const p = plans.find((x) => x.id === e.id); if (p) p.removed = true;
      if (current === e.id) current = (plans.find((x) => !x.removed) || plans[0]).id;
    }
  }
  const s = empty(); s.plans = plans; s.current = current;
  // panel names are the same whichever plan is open
  for (const e of events) if (e.type === 'fields.set' && Array.isArray(e.fields)) s.fields = e.fields;
  for (const e of events) if (e.type === 'panel.name') { if (e.name) s.panelNames[e.id] = e.name; else delete s.panelNames[e.id]; }
  // the planning path belongs to a whole plan (not to the steps inside one step), and the extra-check switches to the person
  // Spec Kit's documents belong to a whole plan too
  for (const e of events) if (e.type === 'paper.set' && e.plan && e.name) { const d = (s.papers[e.plan] ??= {}); if (e.text) d[e.name] = String(e.text); else delete d[e.name]; }
  const findingChoices: Ev[] = [];
  for (const e of events) {
    if (e.type === 'planning.switch') s.switches[e.id] = !!e.on;
    else if (e.type.startsWith('planning.') && e.plan) {
      const p = (s.planning[e.plan] ??= startPlanning());
      if (e.type === 'planning.step') { p.step = Math.max(1, Math.min(19, Number(e.step) || 1)); p.hold = undefined; }
      else if (e.type === 'planning.hold') p.hold = String(e.kit || '');
      else if (e.type === 'planning.short.offer' && !p.short) p.short = { state: 'offered' };
      else if (e.type === 'planning.short.answer') {
        const choices: ShortChoices = {};
        for (const [step, choice] of Object.entries(e.choices || {})) {
          if (choice === 'keep' || choice === 'skip') choices[Number(step)] = choice;
        }
        p.short = { state: 'answered', choices };
      }
      else if (e.type === 'planning.offer') { if (!p.offered[e.id]) p.offered[e.id] = 'asked'; }
      else if (e.type === 'planning.answer') p.offered[e.id] = e.yes ? 'yes' : 'no';
      else if (e.type === 'planning.gate') p.gated = true;
      else if (e.type === 'planning.writer' && (e.writer?.kind === 'claude' || e.writer?.kind === 'openai')) {
        p.writer = { kind: e.writer.kind, model: String(e.writer.model || '').slice(0, 80) };
      }
      else if (e.type === 'planning.review.same' && !p.review?.[`${Number(e.step)}:${e.kind}`]) p.reviewNotice = 'same';
      else if (e.type === 'planning.findings' && Array.isArray(e.findings)) {
        const items = (p.findings ??= {});
        for (const f of e.findings as ReviewFinding[]) {
          if ((f?.kind === 'flag' || f?.kind === 'add') && typeof f.step === 'string' && typeof f.text === 'string') items[findingKey(f)] ??= { kind: f.kind, step: f.step, text: f.text };
        }
      }
      else if (e.type === 'planning.finding.choice' && (e.choice === 'accept' || e.choice === 'ignore')) findingChoices.push(e);
      else if (e.type === 'planning.review') {
        (p.review ??= {})[`${Number(e.step)}:${String(e.kind)}`] = { yes: !!e.yes, verdict: String(e.verdict || ''), why: String(e.why || '').slice(0, 240), by: String(e.by || '').slice(0, 80), same: !!e.same };
        p.reviewNotice = !e.yes ? 'unavailable' : e.same ? 'same' : undefined;
      }
      else if (e.type === 'planning.expert') (p.expert ??= {})[Number(e.step)] = { yes: !!e.yes, why: String(e.why || '').slice(0, 240) };
    }
  }
  for (const e of findingChoices.sort((a, b) => a.t - b.t)) {
    const items = s.planning[e.plan].findings;
    if (items?.[e.id]) items[e.id] = { ...items[e.id], choice: e.choice };
  }
  // everything else belongs to one plan; only the open plan's actions are replayed
  const sc = scope(events, current); s.rewinds = sc.rewinds;
  for (let i = 0; i < events.length; i++) {
    const e = events[i];
    if (e.type.startsWith('plan.') || !sc.counts(e, i)) continue;
    if (e.type === 'contract.set') (s.contracts[e.line] ??= {})[e.field as keyof Contract] = e.value;
    else if (e.type === 'pin.add') (s.pins[e.box] ??= []).push(e.text);
    else if (e.type === 'pin.remove') s.pins[e.box]?.splice(e.index, 1);
    else if (e.type === 'note.add') s.notes.push({ id: e.id, text: e.text, about: e.about, pic: e.pic, link: e.link, kind: e.kind, title: e.title, sources: e.sources, checked: e.checked, missing: e.missing, ...(e.kind === 'review' ? { step: e.step, issues: e.issues, verdict: e.verdict, why: e.why, by: e.by } : {}), ...(e.kind === 'field' ? { step: e.step, items: e.items, source: e.source, by: e.by } : {}) } as any);
    else if (e.type === 'note.edit') { const n = s.notes.find((x) => x.id === e.id); if (n) n.text = e.text; }
    else if (e.type === 'note.remove') s.notes = s.notes.filter((x) => x.id !== e.id);
    else if (e.type === 'chart.op') { s.ops.push(e.op); s.opKeys.push(e.k); s.undone = []; s.undoneKeys = []; }
    else if (e.type === 'chart.undo') { const o = s.ops.pop(); if (o) { s.undone.push(o); s.undoneKeys.push(s.opKeys.pop()!); } }
    else if (e.type === 'chart.redo') { const o = s.undone.pop(); if (o) { s.ops.push(o); s.opKeys.push(s.undoneKeys.pop()!); } }
    else if (e.type === 'check.add') (s.checks[e.box] ??= []).push({ id: e.id, text: e.text, done: false })
    else if (e.type === 'check.toggle') { for (const l of Object.values(s.checks)) { const c = l.find((x) => x.id === e.id); if (c) c.done = !c.done; } }
    else if (e.type === 'check.remove') { for (const b of Object.keys(s.checks)) s.checks[b] = s.checks[b].filter((x) => x.id !== e.id); }
    else if (e.type === 'panel.text') s.panelText[e.id] = e.text;
    else if (e.type === 'line.edit') s.words[e.line] = e.label;
    else if (e.type === 'box.edit') s.edits[e.box] = { ...(s.edits[e.box] || {}), ...e.fields };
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

let events: Ev[] = [];
try { events = (localStorage.getItem(KEY) || '').split('\n').filter(Boolean).map((l) => JSON.parse(l)); } catch { events = []; }
let state = replay(events);
const subs = new Set<() => void>();
const publish = () => { state = replay(events); subs.forEach((f) => f()); };

// Where the record lives, in order of preference:
// 1) inside Claude: Claude's store, private to the person, the same on every device they sign in on;
// 2) opened from the helper on their computer: one file there, shared by devices that can reach it;
// 3) otherwise: this browser only.
let mode: 'local' | 'helper' | 'claude' = 'local';
let pending = 0;
const parse = (t: string) => t.split('\n').filter(Boolean).map((l) => JSON.parse(l));
const rid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

// --- inside Claude
let adb: any = null, uid = '', device = '', mine: Record<string, Ev[]> = {}, waiting: Ev[] = [], remote: Ev[] = [], flushing = false;
const rebuild = () => {
  const seen = new Set(remote.map((e) => e.k));
  events = [...remote, ...waiting.filter((e) => !seen.has(e.k))].sort((a, b) => a.t - b.t);
  publish();
};
async function flush() {
  if (flushing || !waiting.length) return;
  flushing = true;
  try {
    while (waiting.length) {
      const ids = Object.keys(mine).sort();
      let id = ids[ids.length - 1];
      let base = id ? mine[id] : [];
      // each device writes only its own pages of the log, so two devices never overwrite each other
      if (!id || base.length >= 150) { id = `log-${device}-${String(ids.length).padStart(4, '0')}`; base = []; }
      const batch = waiting.slice();
      const next = [...base, ...batch.filter((e) => !base.some((x) => x.k === e.k))];
      await adb.doc(`data/users/${uid}/${id}`).set({ events: next });
      mine[id] = next;
      waiting = waiting.filter((e) => !batch.includes(e));
    }
  } catch {} finally { flushing = false; }
}
async function startClaude() {
  const [db, user] = await Promise.all([cap('db'), cap('user')]);
  if (!db || !user) return false;
  let id: string | null = null;
  try { id = await user.id(); } catch {}
  if (!id) return false;
  adb = db; uid = id;
  try { device = localStorage.getItem('tyroflow.device') || ''; } catch {}
  if (!device) { device = rid(); try { localStorage.setItem('tyroflow.device', device); } catch {} }
  mode = 'claude';
  db.collection(`data/users/${uid}`).onSnapshot((snap: any) => {
    const all: Ev[] = []; const own: Record<string, Ev[]> = {};
    snap.docs.forEach((d: any) => {
      if (!String(d.id).startsWith('log-')) return;
      const evs = ((d.data() || {}).events || []) as Ev[];
      all.push(...evs);
      if (String(d.id).startsWith(`log-${device}-`)) own[d.id] = evs.slice();
    });
    remote = all; if (!flushing) mine = own;
    rebuild(); synced = true;
  }, () => {});
  return true;
}

// --- plans shipped beside the app
// If a file named plans-extra.json sits next to the page, the plans in it are added to this person's record, once each.
// It is how a ready-made plan (a map of a system, say) is handed to someone without them rebuilding it by hand.
let synced = false;
async function addShipped() {
  try {
    const r = await fetch('./plans-extra.json', { cache: 'no-store' }); if (!r.ok) return;
    const packs = await r.json() as Record<string, Ev[]>;
    for (let i = 0; i < 40 && !synced; i++) await new Promise((ok) => setTimeout(ok, 500));   // wait for what is already saved
    if (!synced) return;
    const was = state.current;
    for (const [id, evs] of Object.entries(packs)) {
      if (!Array.isArray(evs) || state.plans.some((p) => p.id === id) || events.some((e) => e.type === 'pack.added' && e.id === id)) continue;
      for (const e of evs) { const { type, t, k, ...rest } = e as any; if (typeof type === 'string') log(type, rest); }
      log('pack.added', { id });   // a pack can also add to a plan that is already there (its handoffs, say); it is still taken in only once
    }
    if (was && was !== state.current) log('plan.open', { id: was });   // stay on the plan the person was on
  } catch {}
}

// --- opened from the helper
async function pull() {
  try { const t = await api('/api/log').then((x) => (x.ok ? x.text() : Promise.reject())); events = parse(t); mode = 'helper'; publish(); synced = true; } catch {}
}
(async () => {
  if (typeof fetch !== 'undefined') setTimeout(addShipped, 1500);
  if (await startClaude()) return;
  if (typeof fetch === 'undefined') return;
  await pull();
  setInterval(async () => {
    if (mode !== 'helper' || pending > 0) return;
    try { const { count } = await api('/api/log/count').then((x) => x.json()); if (count !== events.length) await pull(); } catch {}
  }, 2500);
})();

export function log(type: string, data: Record<string, any> = {}, plan = state.current) {
  const ev: Ev = { t: Date.now(), k: rid(), type, ...data };
  if (!type.startsWith('plan.')) ev.plan = plan;
  events.push(ev);
  if (mode === 'claude') { waiting.push(ev); flush(); }
  else if (mode === 'helper') {
    pending += 1;
    api('/api/log', { method: 'POST', body: JSON.stringify(ev), keepalive: true }).catch(() => {}).finally(() => { pending -= 1; });
  } else {
    try { localStorage.setItem(KEY, events.map((e) => JSON.stringify(e)).join('\n')); } catch {}
  }
  publish();
}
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
// everything that has happened in the open plan, oldest first (for the History list)
export const currentEvents = () => { const sc = scope(events, state.current); return events.filter((e, i) => !e.type.startsWith('plan.') && e.type !== 'panel.name' && e.type !== 'fields.set' && (e.type === 'rewind' ? (e.plan || 'first') === state.current && state.rewinds.some((r) => r.k === e.k) : sc.counts(e, i))); };

// does this plan begin from the sample chart? (the sample itself, or a copy of it, or a copy of a copy)
// The plan as it stood just before one moment in its history (used to show a small picture of the chart at that point).
export const stateBefore = (k: string): State | null => {
  const i = events.findIndex((e) => e.k === k); if (i < 0) return null;
  const upTo = events.slice(0, i); const s = replay(upTo);
  return s.current === state.current ? s : replay([...upTo, { t: 0, type: 'plan.open', id: state.current }]);
};
export const startsFromSample = (id: string): boolean => { let p = state.plans.find((x) => x.id === id); for (let g = 0; p?.from && g < 50; g++) p = state.plans.find((x) => x.id === p!.from); return (p?.id ?? id) === 'first'; };

// The top-level plan a plan belongs to (a step's own inner steps are plans too; the planning path is kept on the outermost one).
export const topOf = (s: State, id = s.current): string => { const p = s.plans.find((x) => x.id === id); return p?.parent ? topOf(s, p.parent) : id; };
export const papersOf = (s: State): Record<string, string> => s.papers[topOf(s)] || {};
export const planningOf = (s: State): Planning => s.planning[topOf(s)] || startPlanning();
