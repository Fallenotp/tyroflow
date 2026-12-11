import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import worker from '../worker.mjs';

const usage = {
  ms: 420,
  errors: 1,
  inputTokens: 10,
  cacheWriteTokens: 5,
  cacheReadTokens: 20,
  outputTokens: 4,
};

function database() {
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync(new URL('../migrations/0001_usage.sql', import.meta.url), 'utf8'));
  const env = {
    USAGE_RATE_LIMITER: { limit: async () => ({ success: true }) },
    USAGE_DB: { prepare: (sql) => ({
      bind: (...args) => ({ run: async () => db.prepare(sql).run(...args) }),
    }) },
  };
  return { db, env };
}

function request(body, { path = '/usage', method = 'POST', headers = { 'content-type': 'application/json' } } = {}) {
  return new Request(`https://receiver.example${path}`, { method, headers, body });
}

test('stores exactly the usage numbers and a receiver timestamp', async () => {
  const { db, env } = database();
  try {
    const res = await worker.fetch(request(JSON.stringify(usage), {
      headers: { 'content-type': 'application/json', 'cf-connecting-ip': '192.0.2.20' },
    }), env);
    assert.equal(res.status, 204);
    const [row] = db.prepare('SELECT * FROM usage').all();
    assert.match(row.received_at, /^\d{4}-\d\d-\d\d /);
    delete row.received_at;
    assert.deepEqual({ ...row }, {
      ms: 420, errors: 1, input_tokens: 10, cache_write_tokens: 5,
      cache_read_tokens: 20, output_tokens: 4,
    });
  } finally {
    db.close();
  }
});

test('rejects unexpected content, fields, and invalid numbers without storing anything', async () => {
  const { db, env } = database();
  try {
    const { ms: _omitted, ...missing } = usage;
    for (const bad of [
      null, [], missing,
      { ...usage, chat: 'private message' },
      { ...usage, error: 'private path' },
      { ...usage, ms: '420' },
      { ...usage, errors: 2 },
      { ...usage, inputTokens: -1 },
      { ...usage, cacheWriteTokens: 3.5 },
      { ...usage, cacheReadTokens: Number.MAX_SAFE_INTEGER + 1 },
    ]) {
      assert.equal((await worker.fetch(request(JSON.stringify(bad)), env)).status, 400);
    }
    assert.equal((await worker.fetch(request('{'), env)).status, 400);
    assert.equal((await worker.fetch(request('{}' + ' '.repeat(1024)), env)).status, 413);
    assert.equal((await worker.fetch(request(JSON.stringify(usage), { headers: {} }), env)).status, 415);
    assert.equal(db.prepare('SELECT count(*) AS n FROM usage').get().n, 0);
  } finally {
    db.close();
  }
});

test('offers only write access to the usage path', async () => {
  assert.equal((await worker.fetch(request('{}', { path: '/' }), {})).status, 404);
  const res = await worker.fetch(request(undefined, { method: 'GET' }), {});
  assert.equal(res.status, 405);
  assert.equal(res.headers.get('allow'), 'POST');
});

test('writes only reports that fit the receiver allowance', async () => {
  const { db, env } = database();
  let remaining = 1;
  env.USAGE_RATE_LIMITER.limit = async ({ key }) => {
    assert.equal(key, '/usage');
    return { success: remaining-- > 0 };
  };
  try {
    const body = JSON.stringify(usage);
    assert.equal((await worker.fetch(request(body), env)).status, 204);
    const rejected = await worker.fetch(request(body), env);
    assert.equal(rejected.status, 429);
    assert.equal(await rejected.text(), '');
    assert.equal(db.prepare('SELECT count(*) AS n FROM usage').get().n, 1);
  } finally {
    db.close();
  }
});

test('writes nothing when the limiter is absent or unavailable', async () => {
  const { db, env } = database();
  try {
    const body = JSON.stringify(usage);
    delete env.USAGE_RATE_LIMITER;
    assert.equal((await worker.fetch(request(body), env)).status, 503);
    env.USAGE_RATE_LIMITER = { limit: async () => { throw new Error('internal details'); } };
    const unavailable = await worker.fetch(request(body), env);
    assert.equal(unavailable.status, 503);
    assert.equal(await unavailable.text(), '');
    assert.equal(db.prepare('SELECT count(*) AS n FROM usage').get().n, 0);
  } finally {
    db.close();
  }
});

test('reports a storage failure without echoing internal details', async () => {
  const { db, env } = database();
  db.close();
  const res = await worker.fetch(request(JSON.stringify(usage)), env);
  assert.equal(res.status, 503);
  assert.equal(await res.text(), '');
});
