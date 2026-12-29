// What a person said is not lost when the voice is not ready.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import './ts.mjs';
const { writeDown, voiceNote, readingNote, sayAloud } = await import('../src/voice.ts');
const settle = async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); };

test('a slow voice: the person is told after a while, and the words still come', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] }); let answer; const got = writeDown('sound', () => new Promise((ok) => { answer = ok; }));
  t.mock.timers.tick(7000); assert.equal(voiceNote(), null); t.mock.timers.tick(200000); assert.equal(voiceNote().state, 'slow'); answer({ ok: true, text: 'buy seeds' }); assert.equal(await got, 'buy seeds'); assert.equal(voiceNote(), null);
});
test('a voice that fails: the recording is kept and can be tried again', async () => {
  const sounds = []; let n = 0; const got = writeDown('sound', async (s) => { sounds.push(s); n += 1; if (n === 1) throw new Error('gone'); return n === 2 ? { ok: false } : { ok: true, text: 'buy seeds' }; });
  await settle(); assert.equal(voiceNote().state, 'kept'); voiceNote().again(); await settle(); assert.equal(voiceNote().state, 'kept'); voiceNote().again(); assert.equal(await got, 'buy seeds'); assert.deepEqual(sounds, ['sound', 'sound', 'sound']);
});
test('only the person lets it go, also while it is still being tried', async (t) => {
  const one = writeDown('sound', async () => ({ ok: false })); await settle(); voiceNote().drop(); assert.equal(await one, ''); assert.equal(voiceNote(), null);
  t.mock.timers.enable({ apis: ['setTimeout'] }); const two = writeDown('sound', (_s, signal) => new Promise((_ok, no) => signal.addEventListener('abort', () => no(new Error('stopped'))))); t.mock.timers.tick(9000); voiceNote().drop(); assert.equal(await two, ''); assert.equal(voiceNote(), null);
});

test('reading aloud never takes the place of what is said about a recording', async () => {
  let end; globalThis.fetch = async () => ({ ok: true, headers: new Map(), json: async () => ({ ok: true, say: true }) }); globalThis.SpeechSynthesisUtterance = function () { end = () => this.onend(); };
  Object.assign(globalThis.window, { speechSynthesis: { cancel() {}, speak() {} } }); const kept = writeDown('sound', async () => ({ ok: false })); await settle(); const read = sayAloud('hello'); for (let i = 0; i < 5; i++) await new Promise((ok) => setImmediate(ok));
  assert.equal(readingNote(), true); assert.equal(voiceNote().state, 'kept'); end(); await read; assert.equal(readingNote(), false); assert.equal(voiceNote().state, 'kept'); voiceNote().drop(); assert.equal(await kept, '');
});
