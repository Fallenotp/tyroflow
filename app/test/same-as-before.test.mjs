// One person, one device, nothing late and nothing lost: after every step the plan has to look exactly as it did with the version from
// before saving was designed anew (4347137). Its own code replays the same record. What the marks of an action are for (docs/saving.md) begins
// only where two devices did not hear of each other.
import { test } from 'node:test';
import assert from 'node:assert/strict';
const kept = {}; for (const [n, value] of Object.entries({ getItem: (k) => kept[k] ?? null, setItem: (k, v) => { kept[k] = String(v); }, removeItem: (k) => { delete kept[k]; } })) Object.defineProperty(kept, n, { value });
globalThis.localStorage = kept;
await import('./ts.mjs');
const { older } = await import('./saving-world.mjs'), live = older('4347137');
let page = null;   // the new version; it starts further down, with what the version before had written
const all = () => Object.keys(kept).filter((k) => k.startsWith('flowchart.change.')).map((k) => JSON.parse(kept[k])).sort((a, b) => a.t - b.t);
const looks = (s) => JSON.stringify({ plans: s.plans, current: s.current, ops: s.ops, undone: s.undone, notes: s.notes, text: s.panelText, checks: s.checks, pins: s.pins, contracts: s.contracts, edits: s.edits, words: s.words, chat: s.chat, rewinds: s.rewinds, planning: s.planning, papers: s.papers });

let runs = 0;   // the page goes on through all of them, so every run has names of its own
// with: who writes. The version before writes without marks, and only its own code says what is there; a plan can go on with the new one.
const before = []; let clock = 1000;
const old = { log: (type, data) => { const s = live.replay(before), e = { t: ++clock, k: `L${clock}`, type, ...data }; if (!type.startsWith('plan.')) e.plan = s.current; before.push(e); return e.k; }, state: () => live.replay(before), points: () => { const s = live.replay(before); return before.filter((e) => e.plan === s.current && !e.type.startsWith('plan.')); }, all: () => before };
const fresh = () => ({ log: page.log, state: page.currentState, points: page.currentEvents, all });
const run = (seed, steps, who = fresh(), goOn = null) => {
  const { log, state: currentState, points: currentEvents, all } = who, { replay, stateBefore } = page ?? {};
  const its = `${++runs}_${seed}`; if (who !== old && !goOn) for (const k of Object.keys(kept)) if (k.startsWith('flowchart.change.')) delete kept[k];
  let r = seed >>> 0; const rnd = () => { r = (r + 0x6D2B79F5) >>> 0; let t = r; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }, some = (a) => a[Math.floor(rnd() * a.length)], story = [];
  const turned = new Set(), from = new Map(), oldFrom = new Map(); let n = 0; const top = goOn ?? `s${its}`; log(...(goOn ? ['plan.open', { id: top }] : ['plan.new', { id: top, name: 'Top' }])); const mine = [top]; if (goOn) for (const e of before) if (e.type === 'plan.new' && e.root === top) { mine.push(e.id); if (e.from) oldFrom.set(e.id, e.from); }   // copies of the version before go on as they always did, so they are compared like any plan
  if (goOn) for (const e of before) if (e.type === 'rewind') turned.add(e.plan);
  // a copy is settled when it is made, on purpose: it is compared as long as nobody went back or forth in what it came from
  // Undone after going back, and then all of it brought back: here the two differ on purpose, see the test below. That plan is left out from then on.
  const back = new Map(goOn ? before.filter((e) => e.type === 'rewind').map((e) => [e.k, { plan: e.plan, acted: false }]) : []), odd = new Set(), comparable = (p) => { if (odd.has(p) || [...odd].some((o) => { for (let x = from.get(p); x; x = from.get(x)) if (x === o) return true; return false; })) return false; if (!from.has(p)) return true; for (let x = from.get(p); x; x = from.get(x) ?? oldFrom.get(x)) if (turned.has(x)) return false; return true; };
  for (let i = 0; i < steps; i++) {
    const s = currentState(), w = rnd(), id = `${its}_${n++}`; let did;
    if (w < 0.2) did = ['chart.op', { op: { op: 'add_box', id } }];
    else if (w < 0.26 && s.ops.length) did = ['chart.op', { op: { op: some(['move', 'remove_box']), id: some(s.ops).id ?? id, moves: [{ id, x: i, y: 1 }] } }];
    else if (w < 0.36) did = ['chart.undo', {}];
    else if (w < 0.43) did = ['chart.redo', {}];
    else if (w < 0.47) did = ['note.add', { id, text: `note ${id}` }];
    else if (w < 0.5 && s.notes.length) did = [some(['note.edit', 'note.remove']), { id: some(s.notes).id, text: `changed ${id}` }];
    else if (w < 0.54) did = ['panel.text', { id: 'extra2', text: `text ${id}`, heard: [] }];
    else if (w < 0.58) did = ['check.add', { box: some(['a', 'b']), id, text: 'item' }];
    else if (w < 0.63 && Object.values(s.checks).flat().length) did = [some(['check.toggle', 'check.toggle', 'check.remove']), { id: some(Object.values(s.checks).flat()).id }];
    else if (w < 0.67) did = ['pin.add', { box: some(['a', 'b']), text: some(['X', 'Y', 'Z']) }];
    else if (w < 0.7) { const box = some(['a', 'b']); if (s.pins[box]?.length) did = ['pin.remove', { box, index: Math.floor(rnd() * s.pins[box].length) }]; }
    else if (w < 0.73) did = [some(['contract.set', 'chat.msg']), { line: 'l', field: 'goal', value: id, who: 'you', text: id, about: 'plan' }];
    else if (w < 0.81) { const points = currentEvents().filter((e) => !e.type.startsWith('rewind')); if (points.length) { turned.add(s.current); did = ['rewind', { before: some(points).k }]; } }
    else if (w < 0.87 && s.rewinds.length) { turned.add(s.current); did = ['rewind.off', { k0: some(s.rewinds).k }]; }
    else if (w < 0.9) { mine.push(`p${id}`); did = ['plan.new', { id: `p${id}`, name: id }]; }
    else if (w < 0.94) { mine.push(`c${id}`); from.set(`c${id}`, s.current); did = ['plan.new', { id: `c${id}`, name: id, from: s.current }]; }
    else did = ['plan.open', { id: some(mine) }];
    if (!did) continue; if (did[0] === 'plan.new' && who === old) did[1].root = top; const on = s.current; if (/undo|redo|pin.remove|check.toggle/.test(did[0])) for (const b of back.values()) if (b.plan === on && (did[0] !== 'chart.redo' || before.every((e) => e.k !== s.undoneBy?.at(-1)))) b.acted = true; if (did[0] === 'rewind.off' && back.get(did[1].k0)?.acted) odd.add(on);
    const named = log(...did); if (did[0] === 'rewind') back.set(named, { plan: on, acted: false }); if (who === old) continue; story.push(`${did[0]} ${did[1].before ?? did[1].k0 ?? did[1].id ?? did[1].op?.id ?? ''}`);
    const events = all(), open = currentState().current; const was = live.replay([...events, { t: 0, type: 'plan.open', id: open }]);
    // the moment it is made a copy looks like its original in any case; only what going back had hidden there cannot be brought back in it
    if (!comparable(open)) { if (did[0] === 'plan.new' && did[1].from && ![...odd].includes(did[1].from) && comparable(did[1].from)) assert.equal(looks({ ...replay(events, open), rewinds: [] }), looks({ ...was, rewinds: [] }), `seed ${seed}, step ${i}, new copy ${open}, after: ${story.slice(-8).join('; ')}`); continue; }
    assert.equal(looks(replay(events, open)), looks(was), `seed ${seed}, step ${i}, ${open}, after: ${story.slice(-8).join('; ')}`); assert.equal(looks({ ...currentState(), plans: [] }), looks({ ...replay(events, open), plans: [] }), `seed ${seed}, step ${i}: on the screen`);   // the page still knows the plans of the runs before
    // the small picture of an earlier moment, as the version before drew it
    const point = some(currentEvents()); if (point) { const pic = stateBefore(point.k), at = events.findIndex((e) => e.k === point.k), then = live.replay([...events.slice(0, at), { t: 0, type: 'plan.open', id: open }]); if (then.current === open) assert.equal(JSON.stringify([pic.ops, pic.notes, pic.panelText]), JSON.stringify([then.ops, then.notes, then.panelText]), `seed ${seed}, step ${i}: the picture of an earlier moment; ${story.slice(-8).join('; ')}`); }
  }
};
const first = Number(process.env.SAME_FIRST) || 1 + Math.floor(Math.random() * 1e9), many = Number(process.env.SAME_RUNS) || 30;   // more of them: SAME_RUNS=300
// histories that the version before wrote, and the new version then finds
const began = []; for (let i = 0; i < Math.min(12, many); i++) { began.push(`s${runs + 1}_${first + i}`); run(first + i, 30, old); }
// the reviewer's case: gone back and undone in the version before, redone and brought back in the new one
for (const [type, data] of [['plan.new', { id: 'mix', name: 'Mix' }], ['chart.op', { op: { op: 'add_box', id: 'A' } }], ['chart.op', { op: { op: 'add_box', id: 'B' } }]]) old.log(type, data); const mixed = old.log('rewind', { before: before.at(-1).k }); old.log('chart.undo', {});
for (const id of ['two', 'three']) { old.log('plan.new', { id, name: id }); old.log('chart.op', { op: { op: 'add_box', id: 'A' } }); old.log('chart.undo', {}); }
for (const e of before) kept[`flowchart.change.${e.k}`] = JSON.stringify(e);
page = await import('../src/record.ts'); const { log, currentState } = page;
test('gone back and undone in the version before, redone and brought back in this one', () => { log('plan.open', { id: 'mix' }); assert.deepEqual(currentState().ops, []); log('chart.redo'); log('rewind.off', { k0: mixed }); assert.deepEqual(currentState().ops.map((o) => o.id), ['A', 'B']); });
test('undone in the version before, and redone in this one while something comes that this page had not heard of: the redo is about that undo', () => {
  for (const [id, meanwhile, right] of [['two', [['chart.op', { op: { op: 'add_box', id: 'B' } }]], ['A', 'B']], ['three', [['chart.op', { op: { op: 'add_box', id: 'B' } }], ['chart.undo', {}]], ['A']]]) {
    log('plan.open', { id }); const redo = log('chart.redo'), events = all(), at = events.findIndex((e) => e.k === redo), other = []; assert.deepEqual(currentState().ops.map((o) => o.id), ['A']);
    for (const [type, data] of meanwhile) other.push({ t: events[at].t, k: `~o${id}${other.length}`, plan: id, type, ...data, ...(type === 'chart.undo' ? { of: `~o${id}0` } : {}) });
    assert.deepEqual(page.replay([...events.slice(0, at), ...other, ...events.slice(at)], id).ops.map((o) => o.id), right, id);
  }
});
test(`${began.length} plans that begin in the version before and go on in this one`, () => { began.forEach((top, i) => run(first + i + 5e8, 40, fresh(), top)); });
test('two goings back, and the first one is brought back: the second still holds', () => {
  log('plan.new', { id: 'q', name: 'Q' }); const a = log('chart.op', { op: { op: 'add_box', id: 'qa' } }), b = log('chart.op', { op: { op: 'add_box', id: 'qb' } }), one = log('rewind', { before: b }); log('rewind', { before: a }); log('rewind.off', { k0: one }); assert.deepEqual(currentState().ops, []);
});
test('undone after going back, and then all of it brought back: the undo stays with the step that the person saw', () => {
  log('plan.new', { id: 'o', name: 'O' }); for (const id of ['o1', 'o2']) log('chart.op', { op: { op: 'add_box', id } }); const third = log('chart.op', { op: { op: 'add_box', id: 'o3' } }), back = log('rewind', { before: third }); log('chart.undo'); log('rewind.off', { k0: back }); const ids = (s) => s.ops.map((o) => o.id);
  assert.deepEqual(ids(currentState()), ['o1', 'o3'], 'o2 was undone, o3 was brought back'); assert.deepEqual(ids(live.replay([...all(), { t: 0, type: 'plan.open', id: 'o' }])), ['o1', 'o2'], 'the version before took o3 instead');
});
test('the runs that failed once', () => { for (const seed of [1, 2, 3, 1010, 1039, 50008, 900051]) run(seed, 60); });
test(`one person alone sees what the version before showed: ${many} runs from ${first}`, () => { for (let i = 0; i < many; i++) run(first + i, 60); });
