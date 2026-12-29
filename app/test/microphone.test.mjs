// One microphone for the page: a recording belongs to the part that started it, whatever opens, closes or comes late.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import './ts.mjs';
const { setEar, start, stop, leave, state, takeWords } = await import('../src/mic.ts');

const turn = () => new Promise((ok) => setTimeout(ok, 5));
// Claude hands out one and the same ear; it says what happens only when the test lets it
const say = { final: [], state: [] }; let stops = 0, starts = 0;
const ear = { start: async () => { starts++; }, stop: async () => { stops++; }, onFinal: (f) => say.final.push(f), onState: (f) => say.state.push(f) };
const now = (s) => say.state.forEach((f) => f({ state: s })), heard = (t) => say.final.forEach((f) => f({ text: t }));
const part = () => { const got = []; return { got, words: (t) => got.push(t) }; };

test('the one ear is listened to once, however often a part of the page is opened', () => { setEar(ear); setEar(ear); setEar(ear); assert.equal(say.final.length, 1); assert.equal(say.state.length, 1); });

test('a part that is gone stops its recording; its late words go to the open chat, not to the next one that records', async () => {
  const old = part(), next = part(), chat = []; const drop = takeWords((t) => chat.push(t)); stops = 0;
  start(old); now('listening'); leave(old); await turn(); assert.equal(stops, 1); now('working');
  start(next); assert.equal(state().owner, old, 'the next one waits until the first is written down');
  heard('first words'); now('idle'); assert.deepEqual([chat, old.got], [['first words'], []]);
  stops = 0; start(next); now('listening'); await turn(); assert.equal(stops, 0, 'nobody stops the new recording'); heard('second words'); now('idle'); assert.deepEqual([next.got, chat], [['second words'], ['first words']]); drop();
});

test('put away before the microphone has opened: it is stopped as soon as it does', async () => {
  const chat = part(); start(chat); stop(chat); await turn(); stops = 0; now('listening'); await turn(); assert.equal(stops, 1); now('idle'); assert.equal(state().phase, 'idle');
});

test('stopped while the browser still asks: the microphone stays taken until it has opened and is closed again, however long that takes', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] }); let open, tells, shut = 0; const slow = { start: () => new Promise((ok) => { open = ok; }), stop: async () => { shut++; }, onFinal: () => {}, onState: (f) => { tells = f; } }; const says = (state) => tells({ state }); const settle = async () => { for (let i = 0; i < 9; i++) await null; };
  setEar(slow); const a = part(), b = part(); start(a); stop(a); await settle(); t.mock.timers.tick(60000); assert.equal(state().owner, a); start(b); assert.equal(state().owner, a, 'no second one opens beside it');
  shut = 0; says('listening'); open(); await settle(); assert.equal(shut, 1, 'closed as soon as it opens'); says('idle'); assert.equal(state().owner, null);
  start(b); stop(b); open(); await settle(); t.mock.timers.tick(4000); assert.equal(state().owner, b, 'open, but it has not said that it is over: it may still come'); says('idle'); assert.equal(state().owner, null); setEar(ear);
});

test('words that come late go to their own part: no other recording begins before the first one says that it is over', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] }); const settle = async () => { for (let i = 0; i < 6; i++) await Promise.resolve(); };
  const a = part(), b = part(); start(a); await settle(); stop(a); t.mock.timers.tick(600000); starts = 0; start(b); assert.deepEqual([state().owner, starts], [a, 0]);
  now('working'); heard('for a'); now('idle'); start(b); now('listening'); heard('for b'); now('idle'); assert.deepEqual([a.got, b.got, state().owner], [['for a'], ['for b'], null]);
});

test('only the one that records can be stopped by name, and a second start does nothing', async () => {
  const a = part(), b = part(); starts = stops = 0; start(a); start(b); now('listening'); stop(b); await turn(); assert.deepEqual([starts, stops, state().owner], [1, 0, a]); stop(); await turn(); assert.equal(stops, 1); now('idle');
});

test('words that nobody can take wait for the next chat', () => { const a = part(); start(a); now('listening'); leave(a); heard('kept'); now('idle'); const chat = []; takeWords((t) => chat.push(t))(); assert.deepEqual(chat, ['kept']); });

test('the browser\'s own recogniser: a mistake does not free the microphone before it is over', async () => {
  const made = []; globalThis.window = { SpeechRecognition: function () { this.start = () => {}; this.stop = () => {}; made.push(this); } };
  const { browserEar } = await import('../src/voice.ts'); const mine = browserEar(), said = []; mine.onState((e) => said.push(e.state)); mine.onFinal(() => {});
  setEar(mine); const a = part(); start(a); await turn(); made[0].onstart(); made[0].onerror({ error: 'not-allowed' }); assert.equal(state().owner, a); start(part()); assert.equal(made.length, 1);
  made[0].onend(); assert.equal(state().owner, null); assert.deepEqual(said, ['listening', 'denied', 'idle']);
  said.length = 0; start(a); await turn(); made[1].onstart(); made[1].onerror({ error: 'network' }); made[0].onend(); assert.equal(state().owner, a, 'an old one ends nothing'); made[1].onend(); assert.deepEqual(said, ['listening', 'failed', 'idle']);
  said.length = 0; start(a); await turn(); made[2].onstart(); made[2].onerror({ error: 'no-speech' }); made[2].onend(); assert.deepEqual(said, ['listening', 'idle']); delete globalThis.window;
});
