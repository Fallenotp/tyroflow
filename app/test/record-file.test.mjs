// The helper says that something is saved only when it is on the disk (docs/saving.md, sentence 2).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { recordFile } from '../helper/record-file.mjs';

test('not said, not shown and not taken for there before it is on the disk; a second try waits for the disk too', async () => {
  let text = '', safe = '', broken = true; const file = () => recordFile({ cut: async (n) => { text = Buffer.from(text).subarray(0, n).toString(); }, read: async () => Buffer.from(text), add: async (t) => { text += t; }, settle: async () => { if (broken) throw new Error('no'); safe = text; } });
  let f = file(); const one = { t: 1, k: 'a', type: 'note.add' };
  await assert.rejects(f.add(one)); broken = false; f = file(); assert.equal(await f.add(one), 1); broken = true;   // now something is settled, and the next one is not
  await assert.rejects(f.add({ ...one, k: 'b' })); await assert.rejects(f.lines()); await assert.rejects(f.add({ ...one, k: 'b' })); assert.ok(!safe.includes('"b"'));
  broken = false; assert.equal(await f.add({ ...one, k: 'b' }), 2); assert.equal(safe, text); assert.deepEqual((await f.lines()).map((l) => JSON.parse(l).k), ['a', 'b']);
});

test('a last line that was cut off is taken away, also when nothing is added after it: the versions before can still read the record', async () => {
  let text = '{"t":1,"k":"a","type":"note.add","text":"Caf\u00e9"}\n{"t":2,"k":"b","text":"Caf\u00e9 \ud83c'; const f = recordFile({ read: async () => Buffer.from(text), add: async (t) => { text += t; }, settle: async () => {}, cut: async (n) => { text = Buffer.from(text).subarray(0, n).toString(); } });
  assert.equal((await f.lines()).length, 1); assert.deepEqual(text.split('\n').filter(Boolean).map((l) => JSON.parse(l).k), ['a']);
  text += '{"t":2,"k":"b","type":"note.add"}'; assert.equal(await f.add({ t: 3, k: 'c', type: 'note.add' }), 3); assert.deepEqual(text.split('\n').filter(Boolean).map((l) => JSON.parse(l).k), ['a', 'b', 'c']);
});

test('a damaged line in the middle is left where it is, and told', async () => {
  let text = '{"t":1,"k":"a","type":"x"}\n{"t":2,"k":"b","ty{"t":3,"k":"c","type":"x"}\n{"t":4,"k":"d","type":"x"}\n'; const before = text; const f = recordFile({ read: async () => Buffer.from(text), add: async (t) => { text += t; }, settle: async () => {}, cut: async () => assert.fail('nothing is cut') });
  assert.equal(await f.damaged(), 1); assert.deepEqual((await f.lines()).map((l) => JSON.parse(l).k), ['a', 'd']); await f.add({ t: 5, k: 'e', type: 'x' }); assert.ok(text.startsWith(before)); assert.equal(await f.damaged(), 1);
});
