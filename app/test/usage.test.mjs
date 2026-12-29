// Usage sharing is off until a person switches it on. The real helper runs, with a receiver set up here, and counts what arrives.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { standIn } from './stand-in.mjs';

const receiver = async () => {
  const came = []; const s = createServer((q, r) => { let t = ''; q.on('data', (d) => (t += d)).on('end', () => { came.push(t); r.writeHead(204).end(); }); });
  await new Promise((ok) => s.listen(0, '127.0.0.1', ok)); return { came, url: `http://127.0.0.1:${s.address().port}/usage`, stop: () => s.close() };
};
const soon = () => new Promise((ok) => setTimeout(ok, 400));

test('nobody has chosen: nothing is sent, also when a receiver is set up', async () => {
  const r = await receiver(), app = await standIn({ USAGE_URL: r.url });
  try { assert.deepEqual(await app.look('/api/usage'), { enabled: false, configured: true }); await app.ask('hello'); await app.ask('hello again'); await soon(); assert.deepEqual(r.came, []); } finally { app.stop(); r.stop(); }
});

test('only the person switches it on, and off again (this also shows that the test would notice a report)', async () => {
  const r = await receiver(), app = await standIn({ USAGE_URL: r.url });
  try {
    assert.equal((await app.post('/api/usage', { enabled: true })).enabled, true); await app.ask('hello'); await soon(); assert.equal(r.came.length, 1);
    assert.equal((await app.post('/api/usage', { enabled: false })).enabled, false); await app.ask('hello'); await soon(); assert.equal(r.came.length, 1);
  } finally { app.stop(); r.stop(); }
});

test('the choice stays after the helper was started again', async () => {
  const r = await receiver(); let app = await standIn({ USAGE_URL: r.url });
  try {
    for (const on of [true, false]) {
      await app.post('/api/usage', { enabled: on }); await app.quit(); app = await standIn({ USAGE_URL: r.url, HOME: app.dir });
      assert.equal((await app.look('/api/usage')).enabled, on); await app.ask('hello'); await soon(); assert.equal(r.came.length, 1);
    }
  } finally { app.stop(); r.stop(); }
});

test('on is taken only from somebody who knows the last choice; off always', async () => {
  const app = await standIn(), ask = globalThis.fetch || globalThis.__get, at = `http://127.0.0.1:${app.port}/api/usage`, tag = async () => (await ask(at)).headers.get('etag');
  const say = (enabled, known) => ask(at, { method: 'POST', headers: { 'content-type': 'application/json', ...(known ? { 'if-match': known } : {}) }, body: JSON.stringify({ enabled }) }).then((r) => r.status);
  try {
    const seen = await tag(); assert.ok(seen); assert.equal(await say(false, seen), 200); assert.equal(await say(true, seen), 412, 'said before the other one, and late'); assert.equal(await say(true), 412, 'without knowing'); assert.equal((await app.look('/api/usage')).enabled, false);
    assert.equal(await say(true, await tag()), 200); assert.equal((await app.look('/api/usage')).enabled, true); assert.equal(await say(false), 200); assert.equal((await app.look('/api/usage')).enabled, false);
  } finally { app.stop(); }
});
