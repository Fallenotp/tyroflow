import './ts.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
const get = globalThis.__get;
const { startPlanning, hearAnswer } = await import('../src/planning.ts');
const { takePaper, skillDue, skillGuide, skillHolds, sayBack } = await import('../src/idea-skills.ts');
const { REFRAME } = await import('../src/skills/reframe.ts');

const at = (step) => ({ ...startPlanning(), step });
const ask = 'So it is a shared recipe box. Is that right?';
// a sample answer whose links point at a small server in this test, so no network is needed
const answer = (base, { list = true, words = 9 } = {}) => [
  ...(list ? ['## Problems it could be', '- storage: you lose recipes', '- sharing: others cannot find them'] : []),
  '## Words', ...Array.from({ length: words }, (_, i) => `- term${i}: what it means. ${base}/ok/${i}`),
  '## Rewritten description', 'A shared recipe repository with tagging.'].join('\n');
// every link that does not open
const dead = async (text) => {
  const bad = [];
  for (const url of text.match(/https?:\/\/[^\s)\]]+/g) || []) { try { if (!(await get(url)).ok) bad.push(url); } catch { bad.push(url); } }
  return bad;
};

test('a vague idea gets the problems, 8 to 12 linked words and a new description before the say-it-back counts', async () => {
  const server = createServer((q, r) => { r.statusCode = q.url.startsWith('/ok/') ? 200 : 404; r.end(); });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    assert.equal(skillDue(at(3), {}, {}), 'reframed');
    assert.ok(skillGuide(at(3), {}, {}).includes(REFRAME));
    assert.equal(sayBack(at(3), {}, {}, ask, 'yes'), null);
    assert.equal(skillHolds(at(3), {}, {}, 4), true);
    const got = takePaper('reframed', answer(base));
    assert.deepEqual(got.missing, []);
    assert.deepEqual(await dead(got.text), []);
    assert.deepEqual(await dead(got.text.replace('/ok/3', '/gone')), [`${base}/gone`]);
    assert.equal(sayBack(at(3), {}, { reframed: got.text }, ask, 'yes'), true);
    assert.equal(skillHolds(at(3), {}, { reframed: got.text }, 4), false);
  } finally { server.close(); }
});
test('too few or too many words, a word with no link, or no new description does not count', () => {
  const b = 'http://x.test';
  for (const bad of [answer(b, { words: 7 }), answer(b, { words: 13 }), answer(b).replace(`${b}/ok/2`, ''), answer(b).replace('A shared recipe repository with tagging.', '')]) assert.equal(takePaper('reframed', bad).ok, false);
});
test('a clear idea that names one problem leaves the list out', () => {
  assert.equal(takePaper('reframed', answer('http://x.test', { list: false })).ok, true);
  assert.match(skillGuide(at(3), {}, {}), /names one problem, leave out "## Problems it could be"/);
});
test('it ships on, and with no_reframe set the app answers as before', () => {
  const off = { no_reframe: true };
  assert.equal(skillDue(at(3), {}, {}), 'reframed');
  assert.equal(skillDue(at(3), off, {}), null);
  assert.equal(skillGuide(at(3), off, {}), '');
  assert.equal(skillGuide(at(5), off, { reframed: 'x' }), '');
  assert.equal(skillHolds(at(3), off, {}, 4), false);
  assert.equal(sayBack(at(3), off, {}, ask, 'yes'), hearAnswer(at(3), ask, 'yes'));
});
test('not while still interviewing', () => assert.equal(skillDue(at(2), {}, {}), null));
test('the skill file is the skill body, byte for byte', () => {
  assert.equal(createHash('sha256').update(REFRAME).digest('hex'), '589947ed77dcd93db66dcba2f8b7b31e429d99dd52290102924c52540cbab5de');
  const src = process.env.REFRAME_SKILL_FILE || '';
  if (existsSync(src)) assert.equal(REFRAME, readFileSync(src, 'utf8').split('\n---\n').slice(1).join('\n---\n').replace(/^\n+/, ''));
});
