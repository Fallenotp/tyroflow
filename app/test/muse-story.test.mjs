import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { rng, story, THEMES } from '../src/muse-story.ts';
import { routines, takes } from './all-takes.mjs';

const draw = (tale, n) => Array.from({ length: n }, () => tale.next());
const seeds = Array.from({ length: 200 }, (_, i) => i + 1);

test('the story file has no import and no unseeded randomness', () => {
  const text = readFileSync(new URL('../src/muse-story.ts', import.meta.url), 'utf8');
  assert.doesNotMatch(text, /^\s*import\b/m);
  assert.doesNotMatch(text, /Math\.random/);
});

test('the same seed gives the same numbers, inside 0 to 1', () => {
  const numbers = (seed) => { const r = rng(seed); return Array.from({ length: 100 }, r); };
  assert.deepEqual(numbers(7), numbers(7));
  assert.notDeepEqual(numbers(7), numbers(8));
  assert.ok(numbers(7).every((n) => n >= 0 && n < 1));
});

test('every one of the 42 routines has a theme, and only those', () => {
  assert.equal(routines.length, 42);
  assert.deepEqual(Object.keys(THEMES).sort(), routines.map((r) => r.name).sort());
});

test('held preview variants are left out, the others are in', () => {
  for (const { name, variants, held } of routines) {
    const listed = takes.filter((t) => t.name === name).map((t) => t.variant);
    const open = Array.from({ length: variants }, (_, i) => i).filter((i) => !held.includes(i));
    assert.deepEqual(listed, open, name);
  }
  assert.ok(takes.every((t) => t.theme === THEMES[t.name] && t.seconds > 0));
});

test('one theme per wait, a begin then middles, never one routine twice running', () => {
  for (const seed of seeds) {
    const tale = story(seed, takes);
    const beats = draw(tale, 120);
    assert.ok(beats.every((b) => b.theme === tale.theme), `seed ${seed} mixed themes`);
    assert.deepEqual(beats.map((b) => b.part), ['begin', ...Array(119).fill('middle')]);
    beats.slice(1).forEach((b, i) => assert.notEqual(b.name, beats[i].name, `seed ${seed} beat ${i + 1}`));
  }
});

test('every theme gets its turn', () => {
  const themes = new Set(seeds.map((seed) => story(seed, takes).theme));
  assert.deepEqual([...themes].sort(), [...new Set(Object.values(THEMES))].sort());
});

test('the same seed and takes give the same first 40 beats', () => {
  assert.deepEqual(draw(story(42, takes), 40), draw(story(42, takes), 40));
});

test('a single forced routine still never runs dry', () => {
  const only = takes.filter((t) => t.name === 'mower');
  const beats = draw(story(3, only), 10);
  assert.deepEqual(beats.slice(0, 5).map((b) => b.variant).sort(), [0, 1, 2, 3, 4]);
});
