// What the fourth review found: cases in which something saved was hidden, changed or swallowed (docs/saving.md).
import { test } from 'node:test';
import assert from 'node:assert/strict';
const kept = {}; for (const [n, value] of Object.entries({ getItem: (k) => kept[k] ?? null, setItem: (k, v) => { kept[k] = String(v); }, removeItem: (k) => { delete kept[k]; } })) Object.defineProperty(kept, n, { value });
globalThis.localStorage = kept;
await import('./ts.mjs');
const { log, replay, inPlan, papersOf, currentState, stateBefore, copyOf } = await import('../src/record.ts'), { makeLedger } = await import('../src/ledger.ts'), { recordFile } = await import('../helper/record-file.mjs');
const all = () => Object.keys(kept).filter((k) => k.startsWith('flowchart.change.')).map((k) => JSON.parse(kept[k])).sort((a, b) => a.t - b.t);

test('a copy of a plan stays as it was made, also when an older change to the original comes later from a device that was away', () => {
  log('plan.new', { id: 'src', name: 'Garden' }); log('chart.op', { op: { op: 'add_box', id: 'a' } }); log('plan.new', { id: 'copy', name: 'Garden, copy', from: 'src' }); log('plan.new', { id: 'copy2', name: 'Copy of the copy', from: 'copy' });
  const events = all(), at = events.findIndex((e) => e.id === 'copy'), late = { t: events[at].t, k: '~0late', type: 'chart.op', plan: 'src', op: { op: 'add_box', id: 'unseen' } }, then = [...events.slice(0, at), late, ...events.slice(at)], boxes = (plan) => replay(then, plan).ops.map((o) => o.id);
  assert.deepEqual([boxes('src'), boxes('copy'), boxes('copy2')], [['a', 'unseen'], ['a'], ['a']]);
});
test('a paper that comes while an inner chart is open is kept with the plan it belongs to', () => {
  log('plan.new', { id: 'whole', name: 'Whole' }); log('plan.new', { id: 'inner', name: 'Inner', parent: 'whole' }); inPlan('inner').log('paper.set', { plan: 'whole', name: 'spec', text: 'The words.' }); inPlan('inner').log('planning.step', { plan: 'whole', step: 6 });
  assert.equal(papersOf(currentState()).spec, 'The words.'); assert.equal(currentState().planning.whole.step, 6); inPlan('inner').log('chart.op', { op: { op: 'add_box', id: 'i' } }); assert.equal(all().at(-1).plan, 'inner');
});
test('a change made right after a shipped plan was added comes after it, whatever the clock says', () => {
  const on = new Map(), l = makeLedger({ shelf: { names: () => [...on.keys()], get: (n) => on.get(n) ?? null, put: (n, t) => on.set(n, t), drop: (n) => on.delete(n) }, now: () => 100, wait: async () => {}, changed() {} });
  l.add({ t: 200, k: 'pack/p/00000', type: 'plan.new', id: 'p' }, true); l.add({ t: 0, k: '~r', type: 'plan.rename', id: 'p', name: 'Mine' }); assert.deepEqual(l.list().map((e) => e.type), ['plan.new', 'plan.rename']); assert.equal(l.list()[0].t, 200);
});
test('bytes that are no letters, and a last line that was cut off: the next change is written whole', async () => {
  let file = Buffer.concat([Buffer.from('{"t":1,"k":"a","type":"x"}\n{"t":2,"k":"b","type":"x","text":"'), Buffer.from([0xff, 0xfe, 0xff]), Buffer.from('"}\n{"t":3,"k":"c","ty')]); const f = recordFile({ read: async () => file, add: async (t) => { file = Buffer.concat([file, Buffer.from(t)]); }, settle: async () => {}, cut: async (n) => { file = file.subarray(0, n); } });
  await f.add({ t: 4, k: 'd', type: 'x' }); assert.equal(file.toString().split('\n').at(-2), '{"t":4,"k":"d","type":"x"}'); assert.ok((await f.lines()).some((l) => JSON.parse(l).k === 'd'));
});
const boxes = (events, plan) => replay(events, plan).ops.map((o) => o.id), add = (id) => log('chart.op', { op: { op: 'add_box', id } });
test('going back in the original, and bringing it all back later, does nothing to a copy; the copy can go back by itself', () => {
  log('plan.new', { id: 'r', name: 'R' }); add('r1'); const second = add('r2'); const back = log('rewind', { before: second }); log('plan.new', { id: 'rc', name: 'R copy', from: 'r' }); log('plan.open', { id: 'r' }); log('rewind.off', { k0: back });
  assert.deepEqual([boxes(all(), 'r'), boxes(all(), 'rc')], [['r1', 'r2'], ['r1']]); const first = all().find((e) => e.op?.id === 'r1').k; log('plan.open', { id: 'rc' }); add('rc1'); log('rewind', { before: first }); assert.deepEqual([boxes(all(), 'r'), boxes(all(), 'rc')], [['r1', 'r2'], []]);
});
test('a copy of a copy that a version before had made is settled too', () => {
  log('plan.new', { id: 'o', name: 'O' }); add('o1'); const e = { t: all().at(-1).t + 0.5, k: 'oldcopy', type: 'plan.new', id: 'oc', name: 'made before', from: 'o' }; kept['flowchart.change.oldcopy'] = JSON.stringify(e);
  const events = all(), upTo = events.filter((x) => x.t <= e.t); assert.deepEqual(boxes(upTo, 'oc'), ['o1']);
  const names = upTo.filter((x) => x.op?.id === 'o1').map((x) => x.k), made = { t: e.t + 1, k: '~occ', type: 'plan.new', id: 'occ', from: 'oc', has: names }, late = { t: e.t - 0.1, k: '~late2', type: 'chart.op', plan: 'o', op: { op: 'add_box', id: 'late' } };
  assert.deepEqual(boxes([...events, made, late].sort((a, b) => a.t - b.t), 'occ'), ['o1']); delete kept['flowchart.change.oldcopy'];
});
test('a copy of a very large plan is saved in parts that are not too big, and is whole', () => {
  log('plan.new', { id: 'big', name: 'Big' }); const events = all(), at = events.at(-1).t, many = Array.from({ length: 12000 }, (_, i) => ({ t: at + (i + 1) / 20000, k: `~z${i}`, type: 'chart.op', plan: 'big', op: { op: 'add_box', id: `z${i}` } }));
  const names = copyOf([...events, ...many], 'big'); assert.equal(names.length, 12000); const cut = [names.slice(0, 5000), names.slice(5000, 10000), names.slice(10000)], made = cut.map((x, i) => (i ? { t: at + 1 + i, k: `~p${i}`, type: 'plan.more', of: '~p0', names: x } : { t: at + 1, k: '~p0', type: 'plan.new', id: 'bigcopy', name: 'Big copy', from: 'big', has: x, many: 12000 }));
  assert.ok(made.every((e) => JSON.stringify(e).length < 300000)); const there = (events2) => replay(events2).plans.some((p) => p.id === 'bigcopy'); assert.deepEqual([there([...events, ...many, made[0], made[2]]), there([...events, ...many, ...made])], [false, true], 'not there before it is whole');
  assert.equal(boxes([...events, ...many, ...made], 'bigcopy').length, 12000); assert.equal(boxes([...events, ...many, ...made, { t: at + 0.00001, k: '~w', type: 'chart.op', plan: 'big', op: { op: 'add_box', id: 'w' } }], 'bigcopy').length, 12000);
});
test('what the history shows as "before" is what going back gives, also in a copy when an older change to the original came later', () => {
  log('plan.new', { id: 'h', name: 'H' }); add('h1'); const y = add('h2'); log('plan.new', { id: 'hc', name: 'H copy', from: 'h' }); assert.deepEqual(stateBefore(y).ops.map((o) => o.id), ['h1']); assert.equal(stateBefore(y).current, 'hc'); log('rewind', { before: y }); assert.deepEqual(currentState().ops.map((o) => o.id), ['h1']);
});
test('a shipped copy says the same on every device: it takes nothing from what this one has', () => {
  log('plan.new', { id: 's', name: 'S' }, 's', 'pack/x/00000', false, 5); add('mine'); log('plan.new', { id: 'sc', name: 'S copy', from: 's' }, 's', 'pack/x/00001', false, 6); assert.equal(all().find((e) => e.k === 'pack/x/00001').has, undefined);
});
const later = (events, k, plan, more) => { const at = events.findIndex((e) => e.k === k); return [...events.slice(0, at), { t: events[at].t, k: `~away-${plan}`, plan, type: 'chart.op', op: { op: 'add_box', id: 'away' }, ...more }, ...events.slice(at)]; };
test('an undo and a redo concern the change that their maker saw, not one that comes later from a device that was away', () => {
  log('plan.new', { id: 'u', name: 'U' }); add('u1'); add('u2'); const undo = log('chart.undo'); assert.deepEqual(boxes(all(), 'u'), ['u1']); assert.deepEqual(boxes(later(all(), undo, 'u'), 'u'), ['u1', 'away']);
  const redo = log('chart.redo'); assert.deepEqual(boxes(all(), 'u').sort(), ['u1', 'u2']); assert.deepEqual(boxes(later(all(), redo, 'u'), 'u').sort(), ['away', 'u1', 'u2']);
  const old = [{ t: 1, k: 'p', type: 'plan.new', id: 'v' }, { t: 2, k: 'a', plan: 'v', type: 'chart.op', op: { op: 'add_box', id: 'v1' } }, { t: 3, k: 'b', plan: 'v', type: 'chart.op', op: { op: 'add_box', id: 'v2' } }, { t: 4, k: 'c', plan: 'v', type: 'chart.undo' }, { t: 5, k: 'd', plan: 'v', type: 'chart.undo' }, { t: 6, k: 'e', plan: 'v', type: 'chart.redo' }]; assert.deepEqual(boxes(old, 'v'), ['v1'], 'those of the versions before go by their place');
});
test('going back hides what its maker saw, not what comes later from a device that was away', () => {
  log('plan.new', { id: 'g', name: 'G' }); add('g1'); const second = add('g2'), back = log('rewind', { before: second }); assert.deepEqual(boxes(all(), 'g'), ['g1']); assert.deepEqual(boxes(later(all(), back, 'g'), 'g'), ['g1', 'away']);
});
test('two people tick the same item, and one takes off a pin while the other had added one before it', () => {
  log('plan.new', { id: 'k', name: 'K' }); log('check.add', { box: 'b', id: 'c1', text: 'Buy seeds' }); log('pin.add', { box: 'b', text: 'one' }); log('pin.add', { box: 'b', text: 'two' }); const tick = log('check.toggle', { id: 'c1' }), off = log('pin.remove', { box: 'b', index: 0 });
  const it = (events) => { const s = replay(events, 'k'); return [s.checks.b[0].done, s.pins.b]; }; assert.deepEqual(it(all()), [true, ['two']]);
  const e = (k) => all().find((x) => x.k === k); assert.deepEqual(it([...all(), { ...e(tick), k: '~tick2', t: e(off).t + 1 }]), [true, ['two']]);
  assert.deepEqual(it(all().flatMap((x) => (x.type === 'pin.add' && x.text === 'one' && x.plan === 'k' ? [{ ...x, k: '~away3', text: 'zero' }, x] : [x]))), [true, ['zero', 'two']]);
  const old = all().map(({ done, of, ...x }) => x); assert.deepEqual(it(old), [true, ['two']], 'those of the versions before mean what they meant'); assert.deepEqual(it(old.map((x) => (x.type === 'pin.remove' ? { ...x, index: -1 } : x))), [true, ['one']]);
});
test('two pins with the same words: the one that is meant is taken off', () => {
  log('plan.new', { id: 'pp', name: 'P' }); for (const text of ['X', 'Y', 'X']) log('pin.add', { box: 'b', text }); log('pin.remove', { box: 'b', index: 2 }); assert.deepEqual(replay(all(), 'pp').pins.b, ['X', 'Y']);
});
test('the oldest changes, which have no name, get the same one on every device, and what was not read yet is not part of a copy', () => {
  const shelf = () => { const on = new Map(); return { names: () => [...on.keys()], get: (n) => on.get(n) ?? null, put: (n, x) => on.set(n, x), drop: (n) => on.delete(n) }; }, led = () => makeLedger({ shelf: shelf(), now: () => 100, wait: async () => {}, changed() {} });
  const N = (id) => ({ t: 1, type: 'chart.op', plan: 'first', op: { op: 'add_box', id } }), one = led(), two = led(); one.hear([N('n1'), N('n1'), N('n2')]); two.hear([N('n1'), N('n1'), N('n2')]); const names = one.list().map((e) => e.k); assert.deepEqual(names, two.list().map((e) => e.k)); assert.equal(new Set(names).size, 3); assert.ok(names.every((k) => k.startsWith('old/') && k.length < 30));
  const has = copyOf(one.list().slice(0, 1), 'first'); assert.deepEqual(boxes([...one.list(), { t: 5, k: '~c', type: 'plan.new', id: 'c', from: 'first', has }], 'c'), ['n1']);
});
test('a shipped going back takes nothing from what this device has', () => {
  log('plan.new', { id: 'sr', name: 'S' }, 'sr', 'pack/y/00000', false, 5); add('mine2'); log('rewind', { before: 'pack/y/00000' }, 'sr', 'pack/y/00001', false, 6); assert.equal(all().find((e) => e.k === 'pack/y/00001').hid, undefined);
});
test('going back hides what it named, also where the point it went back to has not arrived; and a very long list goes in parts', () => {
  log('plan.new', { id: 'w', name: 'W' }); const point = log('panel.text', { id: 'extra2', text: 'too big for the others' }); add('w1'); log('rewind', { before: point }); assert.deepEqual(boxes(all().filter((e) => e.k !== point), 'w'), []);
  const at = all().at(-1).t; log('plan.new', { id: 'long', name: 'Long' }); const start = add('l0'), many = Array.from({ length: 5200 }, (_, i) => `~l${i}`); const events = all(), back = { t: at + 9, k: '~back', plan: 'long', type: 'rewind', before: start, many: 5201, hid: [start, ...many.slice(0, 4999)] }, rest = { t: at + 10, k: '~rest', type: 'plan.more', of: '~back', names: many.slice(4999) };
  const made = [...events, ...many.map((k, i) => ({ t: at + 5, k, plan: 'long', type: 'chart.op', op: { op: 'add_box', id: `l${i}x` } }))]; assert.deepEqual([boxes([...made, back], 'long').length, replay([...made, back], 'long').rewinds.length], [5201, 0], 'half of it does nothing'); assert.deepEqual(boxes([...made, back, rest], 'long'), []);
  log('plan.new', { id: 'mine5', name: 'M' }); const s0 = add('m0'); log('rewind', { before: s0 }); assert.equal(all().at(-1).many, 1);
});
test('a redone step goes back to where it stood: a deletion by somebody else still counts', () => {
  log('plan.new', { id: 'rr', name: 'R' }); add('z'); log('chart.undo'); const redo = log('chart.redo'); assert.deepEqual(boxes(all(), 'rr'), ['z']); const events = later(all(), redo, 'rr', { op: { op: 'remove_box', id: 'z' } }); assert.deepEqual(replay(events, 'rr').ops.map((o) => o.op), ['add_box', 'remove_box']);
});
test('a going back that the version before wrote to one of the nameless changes still means the first of them', () => {
  const on = new Map(), l = makeLedger({ shelf: { names: () => [], get: () => null, put() {}, drop() {} }, now: () => 100, wait: async () => {}, changed() {} }); void on;
  l.hear([{ t: 1, type: 'note.add', id: 'n', text: 'x' }, { t: 2, k: 'r', type: 'rewind', plan: 'first' }]); assert.equal(replay(l.list(), 'first').notes.length, 0);
});
test('a redo takes back its own undo, not a newer one of somebody else', () => {
  log('plan.new', { id: 'uu', name: 'U' }); add('A'); const first = log('chart.undo'), e = (k, type, more) => ({ t: all().at(-1).t + more.n, k, plan: 'uu', type, ...more }); assert.ok(first);
  const a = all().filter((x) => x.plan === 'uu' && x.type === 'chart.op')[0].k, one = [e('~r1', 'chart.redo', { n: 1, back: first }), e('~u2', 'chart.undo', { n: 2, of: a }), e('~bb', 'chart.op', { n: 3, op: { op: 'add_box', id: 'B' } })]; const s = replay([...all(), ...one, e('~r2', 'chart.redo', { n: 4, back: first })], 'uu');
  assert.deepEqual(s.ops.map((o) => o.id), ['B']); assert.deepEqual(replay([...all(), ...one, e('~r2', 'chart.redo', { n: 4, back: '~u2' })], 'uu').ops.map((o) => o.id), ['A', 'B']);
});
