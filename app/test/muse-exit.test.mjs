import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { EXIT_MS, playhead, story } from '../src/muse-story.ts';
import { takes } from './all-takes.mjs';

// A playhead on a real story; times are in milliseconds and handed in, so no clock is needed.
function start(now = 1000) {
  const tale = story(5, takes);
  let drawn = 0;
  const head = playhead(now, () => { drawn++; return tale.next(); });
  return { head, drawn: () => drawn };
}

test('the exit is 580 ms and the director reads no clock', () => {
  assert.equal(EXIT_MS, 580);
  assert.doesNotMatch(readFileSync(new URL('../src/muse-story.ts', import.meta.url), 'utf8'),
    /Date\.|performance\.|setTimeout/);
});

test('the first tick starts the first take, and a cut plays the way off before the next', () => {
  const { head } = start(1000);
  assert.equal(head.tick(1000).part, 'begin');
  assert.equal(head.phase, 'play');
  assert.equal(head.tick(5000), null);
  head.cut(9000);
  assert.equal(head.phase, 'exit');
  assert.equal(head.tick(9579), null);
  assert.equal(head.tick(9580).part, 'middle');
  assert.equal(head.phase, 'play');
});

test('leaving during a take is gone after 580 ms', () => {
  const { head, drawn } = start(1000);
  head.tick(1000);
  head.leave(3000);
  assert.equal(head.phase, 'exit');
  assert.equal(head.tick(3579), null);
  assert.equal(head.phase, 'exit');
  head.tick(3580);
  assert.equal(head.phase, 'gone');
  assert.equal(drawn(), 1);
});

test('leaving between takes keeps that way off and starts nothing', () => {
  const { head, drawn } = start(1000);
  head.tick(1000);
  head.cut(9000);
  head.leave(9300);
  head.tick(9580);                       // the way off that was already playing ends here
  assert.equal(head.phase, 'gone');
  assert.equal(drawn(), 1);
});

test('leaving twice does not move the end', () => {
  const { head } = start(1000);
  head.tick(1000);
  head.leave(3000);
  head.leave(3400);
  head.tick(3580);
  assert.equal(head.phase, 'gone');
});

test('once gone it stays gone', () => {
  const { head, drawn } = start(1000);
  head.tick(1000);
  head.leave(3000);
  head.tick(3580);
  head.cut(4000);
  head.leave(4000);
  for (const t of [4000, 10000, 1e9]) assert.equal(head.tick(t), null);
  assert.equal(head.phase, 'gone');
  assert.equal(drawn(), 1);
});

test('when nothing fits it waits and asks again', () => {
  let room = false;
  const beat = { name: 'sit', part: 'begin' };
  const head = playhead(0, () => (room ? beat : null));
  assert.equal(head.tick(0), null);
  assert.equal(head.phase, 'exit');
  room = true;
  assert.equal(head.tick(16), beat);
  assert.equal(head.phase, 'play');
});

test('the stage uses that one constant, not its own 580', () => {
  const stage = readFileSync(new URL('../src/stick.ts', import.meta.url), 'utf8');
  assert.match(stage, /import \{[^}]*\bEXIT_MS\b[^}]*\} from '\.\/muse-story'/);
  assert.doesNotMatch(stage, /\b580\b/);
});
