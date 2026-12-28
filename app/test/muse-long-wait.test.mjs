import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EXIT_MS, story } from '../src/muse-story.ts';
import { takes } from './all-takes.mjs';

const WAIT = 180;
const seeds = Array.from({ length: 50 }, (_, i) => i + 1);

// Every beat of a wait, up to the first one that starts past the 3 minutes.
function wait(seed) {
  const tale = story(seed, takes);
  const beats = [tale.next()];
  while (beats.at(-1).at <= WAIT) beats.push(tale.next());
  return beats;
}
const id = (b) => `${b.name}:${b.variant}`;

test('a 3-minute wait is never empty for longer than the way off', () => {
  for (const seed of seeds) {
    const beats = wait(seed);
    assert.equal(beats[0].at, 0);
    beats.slice(1).forEach((b, i) => {
      const gap = b.at - (beats[i].at + beats[i].seconds);
      assert.ok(gap >= 0 && gap <= EXIT_MS / 1000 + 1e-9, `seed ${seed} gap ${gap}`);
    });
  }
});

test('no routine plays twice running', () => {
  for (const seed of seeds) {
    const beats = wait(seed);
    beats.slice(1).forEach((b, i) => assert.notEqual(b.name, beats[i].name, `seed ${seed}`));
  }
});

test('nothing repeats before its theme is spent', () => {
  for (const seed of seeds) {
    const beats = wait(seed);
    const pool = takes.filter((t) => t.theme === beats[0].theme).length;
    for (let start = 0; start < beats.length; start += pool) {
      const round = beats.slice(start, start + pool).map(id);
      assert.equal(new Set(round).size, round.length, `seed ${seed} from beat ${start}`);
    }
  }
});

test('50 seeds give 50 different waits, and each replays exactly', () => {
  const lists = seeds.map((seed) => wait(seed).map(id).join());
  assert.equal(new Set(lists).size, seeds.length);
  assert.deepEqual(seeds.map((seed) => wait(seed).map(id).join()), lists);
});
