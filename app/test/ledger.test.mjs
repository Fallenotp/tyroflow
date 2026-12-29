// Small cases of docs/saving.md that the random runs meet only now and then.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import './ts.mjs';
const { makeLedger } = await import('../src/ledger.ts');
const shelf = () => { const on = new Map(); return { on, names: () => [...on.keys()], get: (n) => on.get(n) ?? null, put: (n, t) => { on.set(n, t); }, drop: (n) => { on.delete(n); } }; };
const settle = () => new Promise((ok) => setTimeout(ok, 5));

test('a change that was too big is kept, and never covers a later one', async () => {
  const s = shelf(); let clock = 100; const l = makeLedger({ shelf: s, now: () => (clock += 10), wait: settle, changed() {} }); l.lives({ add: async ([e]) => (e.text.length > 50 ? { saved: [], refused: [e.k] } : { saved: [e.k] }) });
  l.add({ t: 0, k: '~one', type: 'panel.text', text: 'a' }); await settle(); l.add({ t: 0, k: '~big', type: 'panel.text', text: 'x'.repeat(99) }); await settle(); l.add({ t: 0, k: '~short', type: 'panel.text', text: 'b' }); await settle();
  assert.deepEqual(l.list().map((e) => e.k), ['~one', '~big', '~short']); assert.equal(l.trouble().refused, 1); assert.ok(s.get('flowchart.change.~big'));
  // the page is opened again, and nobody has refused anything yet; and another device, whose clock is behind, wrote later in the file
  const again = makeLedger({ shelf: s, now: () => (clock += 10), wait: settle, changed() {} }); again.hear([...l.list().filter((e) => e.k !== '~big'), { t: 1, k: '~slow', type: 'panel.text', text: 'c' }]);
  assert.deepEqual(again.list().map((e) => e.k), ['~slow', '~one', '~big', '~short']);
});
test('what is no change is no change, and what a name says is settled when it is first heard', () => {
  const l = makeLedger({ shelf: shelf(), now: () => 1, wait: settle, changed() {} }); l.hear([{ t: 1, k: 'a', type: 'x', says: 1 }]); l.hear([null, 5, { t: 2 }, { t: 9, k: 'a', type: 'x', says: 2 }, { t: 3, k: 'b', type: 'x' }]); l.hear({ ok: false });
  assert.deepEqual(l.list().map((e) => [e.k, e.t, e.says]), [['a', 1, 1], ['b', 3, undefined]]);
});
test('the changes of the versions before keep the order of their lines, and new ones are placed by their time', () => {
  const l = makeLedger({ shelf: shelf(), now: () => 50, wait: settle, changed() {} }); l.hear([{ t: 10, k: 'x', type: 'a' }, { t: 9, k: 'c', type: 'a' }, { t: 10, k: 'b', type: 'a' }, { t: 30, k: '~n', type: 'a' }, { t: 12, k: 'late', type: 'a' }, { t: 20, k: 'pack/p/00001', type: 'a' }]);
  assert.deepEqual(l.list().map((e) => e.k), ['x', 'c', 'b', 'pack/p/00001', '~n', 'late'], 'what is missing of a shipped plan goes to its own place, also when it comes last'); l.add({ t: 0, k: '~mine', type: 'a' }); assert.equal(l.list().at(-1).k, '~mine');
});
