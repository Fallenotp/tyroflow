import './ts.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const { KEPT, ARCHIVE_CAP, ARCHIVE_NOTE, keepEvent, archiveList } = await import('../src/archive.ts');

const pic = (n, over = {}) => ({ seed: 1000 + n, act: 'wave', variant: n % 3, window: [800, 600], panel: 'details', plan: 'first', when: n, ...over });
// what the record holds after log(): the kept picture plus its own t, k and plan
const ev = (n, over = {}) => ({ t: n, k: `k${n}`, type: KEPT, ...pic(n), ...over });
const log = (count) => Array.from({ length: count }, (_, i) => ev(i + 1));
const whens = (list) => list.map((x) => x.recipe.when);

test('keeping makes one event with the recipe fields and no image data', () => {
  const e = keepEvent({ ...pic(1), image: 'data:image/png;base64,AAAA', pixels: [1, 2, 3] });
  assert.deepEqual(Object.keys(e).sort(), ['act', 'panel', 'plan', 'seed', 'type', 'variant', 'when', 'window']);
  assert.equal(e.type, KEPT);
  assert.ok(!JSON.stringify(e).includes('data:'));
  assert.ok(Object.values(e).every((v) => typeof v !== 'string' || v.length <= 64));
});

test('keeping refuses a picture the contract does not allow', () => {
  const bad = [
    pic(1, { seed: 1.5 }), pic(1, { seed: '7' }), pic(1, { act: '' }), pic(1, { act: 'a'.repeat(65) }),
    pic(1, { variant: -1 }), pic(1, { window: [800] }), pic(1, { window: [800, 'x'] }), pic(1, { panel: 'p'.repeat(65) }),
    pic(1, { plan: undefined }), pic(1, { when: NaN }), null, 'wave', 42,
  ];
  for (const b of bad) assert.equal(keepEvent(b), null, JSON.stringify(b));
});

test('51 kept pictures give a list of exactly the cap, newest first, oldest gone', () => {
  const list = archiveList(log(51));
  assert.equal(list.length, ARCHIVE_CAP);
  assert.equal(list[0].recipe.when, 51);
  assert.equal(list.at(-1).recipe.when, 51 - ARCHIVE_CAP + 1);
  assert.ok(!whens(list).includes(1));
  assert.deepEqual(whens(list), [...whens(list)].sort((a, b) => b - a));
});

test('5 kept pictures give 5 (the control: nothing dropped under the cap)', () => {
  const list = archiveList(log(5));
  assert.deepEqual(whens(list), [5, 4, 3, 2, 1]);
  assert.deepEqual(list.map((x) => x.position), [1, 2, 3, 4, 5]);
});

test('the cap is a named constant and the caller can hand a smaller one', () => {
  assert.ok(Number.isInteger(ARCHIVE_CAP) && ARCHIVE_CAP > 0);
  assert.deepEqual(whens(archiveList(log(10), undefined, 3)), [10, 9, 8]);
});

test('the same log gives the same list every time, whatever order it arrives in', () => {
  const events = log(30);
  const before = JSON.stringify(events);
  const a = archiveList(events);
  assert.deepEqual(archiveList(events), a);
  assert.equal(JSON.stringify(events), before, 'the log is not changed');
  assert.deepEqual(archiveList([...events].reverse()), a);
  assert.deepEqual(archiveList([...events.slice(15), ...events.slice(0, 15)]), a);
});

test('two pictures kept at the same moment: the one logged later comes first', () => {
  const list = archiveList([ev(1, { when: 5, seed: 1 }), ev(2, { when: 5, seed: 2 })]);
  assert.deepEqual(list.map((x) => x.recipe.seed), [2, 1]);
});

test('a bad or half-written event is skipped, not a crash', () => {
  const good = log(3);
  const junk = [
    null, undefined, 7, 'text', [], {}, { type: KEPT },
    { ...ev(9), seed: undefined }, { ...ev(9), window: [800] }, { ...ev(9), act: 'a'.repeat(65) }, { ...ev(9), when: 'soon' },
    { type: KEPT, seed: 4, act: 'wa' },   // cut off half way
  ];
  assert.deepEqual(whens(archiveList([junk[0], ...good, ...junk.slice(1)])), [3, 2, 1]);
  assert.deepEqual(archiveList(junk), []);
  assert.deepEqual(archiveList(null), []);
});

test('other events in the record are ignored', () => {
  const mixed = [{ t: 1, k: 'a', type: 'note.add', text: 'hi' }, ev(2), { t: 3, k: 'b', type: 'chart.op', op: {} }];
  assert.deepEqual(whens(archiveList(mixed)), [2]);
});

test('an item is its position, the recipe unchanged, and the fixed line', () => {
  const [item] = archiveList([ev(4)]);
  assert.equal(item.position, 1);
  assert.equal(item.note, ARCHIVE_NOTE);
  assert.equal(ARCHIVE_NOTE, 'plays again, not always exactly the same');
  assert.deepEqual(item.recipe, { type: KEPT, seed: 1004, act: 'wave', variant: 1, window: [800, 600], panel: 'details', plan: 'first', when: 4 });
});

test('the list can be limited to one plan', () => {
  const events = [ev(1, { plan: 'a' }), ev(2, { plan: 'b' }), ev(3, { plan: 'a' })];
  assert.deepEqual(whens(archiveList(events, 'a')), [3, 1]);
  assert.deepEqual(whens(archiveList(events)), [3, 2, 1]);
});

test('it works through the real record: keep, replay, list', async () => {
  const { log: record, currentEvents } = await import('../src/record.ts');
  for (let i = 1; i <= 3; i++) record(keepEvent(pic(i)).type, (({ type, ...rest }) => rest)(keepEvent(pic(i))));
  const list = archiveList(currentEvents());
  assert.deepEqual(whens(list), [3, 2, 1]);
  assert.equal(list[0].recipe.plan, 'first');
});

test('the archive adds no place to save things and no chance', () => {
  const src = readFileSync(new URL('../src/archive.ts', import.meta.url), 'utf8');
  for (const word of ['localStorage', 'sessionStorage', 'indexedDB', 'fetch(', 'Math.random', 'Date.now', 'writeFile', 'import ']) {
    assert.ok(!src.includes(word), `archive.ts must not use ${word}`);
  }
});
