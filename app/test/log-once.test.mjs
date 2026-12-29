// An entry that a device sends again, because it did not hear that it had arrived, is written down once.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appendFileSync, readFileSync, rmSync, mkdirSync } from 'node:fs';
import { request } from 'node:http';
import { join } from 'node:path';
import { standIn } from './stand-in.mjs';

test('sent twice, also at the same moment: written once, in the order in which they came', async () => {
  const app = await standIn(); const ev = (k, more = {}) => ({ t: 1, k, type: 'note.add', id: k, ...more });
  try {
    const counts = await Promise.all([ev('a'), ev('a'), ev('b', { text: 'says "k":"c"' }), ev('c'), ev('b')].map((e) => app.post('/api/log', e)));
    assert.ok(counts.every((x) => x.ok)); assert.equal((await app.look('/api/log/count')).count, 3);
    assert.deepEqual(readFileSync(join(app.dir, 'record.ndjson'), 'utf8').trim().split('\n').map((l) => JSON.parse(l).k).sort(), ['a', 'b', 'c']);
    await app.post('/api/log', { t: 1, type: 'note.add', id: 'x' }); await app.post('/api/log', { t: 1, type: 'note.add', id: 'x' }); assert.equal((await app.look('/api/log/count')).count, 5, 'entries without a name are all kept, as before');
  } finally { app.stop(); }
});

test('one after the other: the same order on the disk; and what cannot be written down is refused for now, not for good', async () => {
  const app = await standIn(); const file = join(app.dir, 'record.ndjson');
  try {
    for (const k of ['z', 'm', 'a', 'm', 'q']) await app.post('/api/log', { t: 1, k, type: 'note.add', id: k });
    assert.deepEqual(readFileSync(file, 'utf8').trim().split('\n').map((l) => JSON.parse(l).k), ['z', 'm', 'a', 'q']);
    rmSync(file); mkdirSync(file); assert.equal(await app.status('/api/log', { t: 1, k: 'n', type: 'note.add' }), 503);
    assert.equal((await app.look('/api/log/count')).ok, false, 'a record that cannot be read is not an empty one'); assert.equal(JSON.parse(await app.text('/api/log')).ok, false);
    assert.equal(await app.status('/api/log', []), 400); rmSync(file, { recursive: true }); assert.equal(await app.status('/api/log', { t: 1, k: 'n', type: 'note.add' }), 200);
  } finally { app.stop(); }
});

test('an entry of which only a part reached the disk is written again whole, and takes nothing else with it', async () => {
  const app = await standIn(); const file = join(app.dir, 'record.ndjson'), ev = (k) => ({ t: 1, k, type: 'note.add', id: k, text: 'Water the beds' });
  const kept = async () => (await app.text('/api/log')).split('\n').map((l) => JSON.parse(l).k);
  try {
    await app.post('/api/log', ev('a')); appendFileSync(file, JSON.stringify(ev('b')).slice(0, 30));   // the disk was full in the middle of b
    assert.equal((await app.look('/api/log/count')).count, 1); assert.deepEqual(await kept(), ['a']);
    assert.equal((await app.post('/api/log', ev('b'))).count, 2); await app.post('/api/log', ev('c')); assert.deepEqual(await kept(), ['a', 'b', 'c']);
    appendFileSync(file, JSON.stringify(ev('d')));   // all of it arrived except the end of the line
    assert.equal((await app.post('/api/log', ev('d'))).count, 4); await app.post('/api/log', ev('e')); assert.deepEqual(await kept(), ['a', 'b', 'c', 'd', 'e']);
  } finally { app.stop(); }
});

test('a letter that is cut in two on the way arrives whole', async () => {
  const app = await standIn(); const text = 'Caf\u00e9 \u{1f331} '.repeat(3000), body = Buffer.from(JSON.stringify({ t: 1, k: 'long', type: 'note.add', id: 'long', text }));
  try {
    const cut = body.indexOf(Buffer.from('\u00e9')) + 1, q = request({ host: '127.0.0.1', port: app.port, path: '/api/log', method: 'POST', headers: { 'content-type': 'application/json', 'content-length': body.length } });
    const sent = new Promise((ok, no) => q.on('response', (r) => r.resume().on('end', () => ok(r.statusCode))).on('error', no));
    q.write(body.subarray(0, cut)); await new Promise((ok) => setTimeout(ok, 150)); q.end(body.subarray(cut)); assert.equal(await sent, 200);
    assert.equal(JSON.parse(await app.text('/api/log')).text, text);
  } finally { app.stop(); }
});

test('one that is too big is told so, and the next one still comes in', async () => {
  const app = await standIn(); try { assert.equal(await app.status('/api/log', { t: 1, k: 'big', type: 'note.add', text: 'x'.repeat(3 * 1024 * 1024) }), 413); assert.equal(await app.status('/api/log', { t: 1, k: 'small', type: 'note.add' }), 200); assert.equal((await app.look('/api/log/count')).count, 1); } finally { app.stop(); }
});

test('a record with bytes that are no letters and a last line that was cut off: what is saved next can be read again', async () => {
  const app = await standIn(), file = join(app.dir, 'record.ndjson'); try {
    appendFileSync(file, Buffer.concat([Buffer.from('{"t":1,"k":"a","type":"x"}\n{"t":2,"k":"b","type":"x","text":"'), Buffer.from([0xff, 0xfe, 0xff, 0xfe]), Buffer.from('"}\n{"t":3,"k":"c","ty')]));
    assert.equal((await app.post('/api/log', { t: 4, k: 'd', type: 'x' })).ok, true); const lines = (await app.text('/api/log')).split('\n').flatMap((l) => { try { return [JSON.parse(l).k]; } catch { return []; } }); assert.ok(lines.includes('d') && lines.includes('a'), lines.join());
  } finally { app.stop(); }
});
