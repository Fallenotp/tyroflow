// Runs the real startStick headless, on a fake clock and a canvas that draws nowhere.
// It shows what the stage does, not how it looks: that still needs a person and a browser.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { THEMES } from '../src/muse-story.ts';

// The app imports './muses' without an extension; node needs to be told it is TypeScript.
registerHooks({ resolve(specifier, context, next) {
  const bare = /^\.\.?\/[^.]*$/.test(specifier) && context.parentURL?.endsWith('.ts');
  return next(bare ? `${specifier}.ts` : specifier, context);
} });

let clock = 0, frames = new Map(), timers = new Map(), ids = 0, hidden = false;
const listeners = {};
const listen = { addEventListener: (type, fn) => { listeners[type] = fn; }, removeEventListener() {} };
const nothing = { width: 0, addColorStop() {} };
// What the canvas was told, and where the chat shows its small waiting phrase.
const caption = { left: 20, top: 488, width: 150, height: 16 };
let drawnAt = 0, onCaption = false, resized;
const context = new Proxy({}, { get: (set, key) => (key in set ? set[key] : (...a) => {
  if (key === 'stroke' || key === 'fill' || key === 'fillText') { drawnAt = clock; onCaption = true; }
  if (key === 'clearRect' && a[0] <= caption.left && a[1] <= caption.top && a[0] + a[2] >= caption.left + caption.width
      && a[1] + a[3] >= caption.top + caption.height) onCaption = false;
  return nothing;
}) });
const realClear = globalThis.clearTimeout;
globalThis.clearTimeout = (id) => (timers.delete(id) || realClear(id));
performance.now = () => clock;
globalThis.requestAnimationFrame = (fn) => { frames.set(++ids, fn); return ids; };
globalThis.cancelAnimationFrame = (id) => frames.delete(id);
globalThis.window = { ...listen, devicePixelRatio: 1,
  setTimeout: (fn, ms) => { timers.set(++ids, { at: clock + ms, fn }); return ids; } };
let canvas, attached = false;
globalThis.document = { ...listen, get hidden() { return hidden; },
  createElement: () => (canvas = { dataset: {}, style: {}, width: 0, height: 0, setAttribute() {},
    getContext: () => context, remove: () => { attached = false; } }) };
globalThis.IntersectionObserver = class { observe() {} disconnect() {} };
globalThis.ResizeObserver = class { constructor(fn) { resized = fn; } observe() {} disconnect() {} };
globalThis.getComputedStyle = () => ({ color: '#000', getPropertyValue: () => '#06f' });
Math.random = () => { throw new Error('unseeded randomness'); };

const { startStick } = await import('../src/stick.ts');

let size = { width: 420, height: 520 };
const body = { ...listen, scrollTop: 0, offsetLeft: 0, offsetTop: 0,
  parentElement: { appendChild: () => { attached = true; } },
  getBoundingClientRect: () => ({ left: 0, top: 0, ...size }),
  querySelectorAll: () => [],
  querySelector: (selector) => selector === '.wait-line' ? { getBoundingClientRect: () => caption } : null };

function open(seed, only = '') {
  clock = 1000; hidden = false; frames = new Map(); timers = new Map(); body.scrollTop = 0;
  size = { width: 420, height: 520 }; drawnAt = clock;
  const stage = startStick(body, seed, only);
  assert.ok(stage);
  return stage;
}
function run(ms, each) {
  for (const end = clock + ms; clock < end;) {
    clock = Math.min(end, clock + 16);
    for (const [id, t] of timers) if (t.at <= clock) { timers.delete(id); t.fn(); }
    const due = [...frames.values()];
    frames.clear();
    for (const fn of due) fn(clock);
    each?.();
  }
}
// Every take that starts while the stage runs, and how long each way off lasted.
function watch(ms) {
  const takes = [], gaps = [];
  let beat = '', offSince;
  const look = () => {
    if (canvas.dataset.exit && offSince === undefined) offSince = clock;
    if (canvas.dataset.beat === beat) return;
    beat = canvas.dataset.beat;
    if (offSince !== undefined) gaps.push(clock - offSince);
    offSince = undefined;
    takes.push({ name: canvas.dataset.routine, variant: canvas.dataset.variant, at: clock });
  };
  look();
  run(ms, look);
  return { takes, gaps };
}
const ids_ = (takes) => takes.map((t) => `${t.name}:${t.variant}`);
function untilWayOff() {
  for (let i = 0; i < 2000 && !canvas.dataset.exit; i++) run(16);
  assert.ok(canvas.dataset.exit, 'no take ever ended');
}

test('a 3-minute wait stays busy with one theme and no routine twice running', () => {
  for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
    open(seed);
    const { takes, gaps } = watch(180_000);
    assert.ok(attached, `seed ${seed} left the stage`);
    assert.ok(takes.length >= 15, `seed ${seed} played only ${takes.length} takes`);
    assert.equal(new Set(takes.map((t) => THEMES[t.name])).size, 1, `seed ${seed} mixed themes`);
    takes.slice(1).forEach((t, i) => {
      assert.notEqual(t.name, takes[i].name, `seed ${seed} at ${t.at}`);
      assert.ok(t.at - takes[i].at <= 13_000, `seed ${seed} ${takes[i].name} ran ${t.at - takes[i].at} ms`);
    });
    assert.ok(gaps.every((g) => g <= 600), `seed ${seed} gaps ${gaps}`);
  }
});

test('a seed replays its wait, and another seed differs', () => {
  const wait = (seed) => { open(seed); return ids_(watch(60_000).takes); };
  assert.deepEqual(wait(11), wait(11));
  assert.notDeepEqual(wait(11), wait(12));
});

test('the reply takes the muse off in 580 ms, during a take', () => {
  const stage = open(21);
  run(2000);
  stage.leave();
  run(560);
  assert.ok(attached);
  run(40);
  assert.ok(!attached);
});

test('the reply during a way off ends it on time and starts nothing', () => {
  const stage = open(22);
  untilWayOff();
  const beat = canvas.dataset.beat;
  run(300);
  stage.leave();
  stage.leave();
  run(300);
  assert.ok(!attached);
  assert.equal(canvas.dataset.beat, beat);
});

test('hiding the window between takes pauses the show instead of ending it', () => {
  open(23);
  untilWayOff();
  const beat = canvas.dataset.beat;
  hidden = true;
  listeners.visibilitychange();
  run(5000);
  assert.ok(attached);
  hidden = false;
  listeners.visibilitychange();
  run(100);
  assert.notEqual(canvas.dataset.beat, beat);
});

test('tyroflow.stick still forces one routine, take after take', () => {
  open(31, 'mower:2');
  const { takes } = watch(30_000);
  assert.ok(takes.length >= 3);
  assert.deepEqual([...new Set(ids_(takes))], ['mower:2']);
});

test('a forced preview variant still plays', () => {
  open(32, 'ballet:1');
  assert.equal(`${canvas.dataset.routine}:${canvas.dataset.variant}`, 'ballet:1');
});

// The longest the stage showed nothing, frame by frame.
function longestBlank(ms) {
  let worst = 0;
  run(ms, () => { worst = Math.max(worst, attached ? clock - drawnAt : Infinity); });
  return worst;
}

test('a chat that shrinks mid-wait still gets something that fits, inside a second', () => {
  for (let seed = 1; seed <= 40; seed++) {
    open(seed);
    run(2000);
    size = { width: 120, height: 100 };
    resized();
    const blank = longestBlank(30_000);
    assert.ok(blank <= 1000, `seed ${seed} was blank for ${blank} ms`);
  }
});

test('a scroll that sends the take off is followed by the next take', () => {
  open(33, 'broom:0');
  run(1000);
  const beat = canvas.dataset.beat;
  body.scrollTop = 40;
  listeners.scroll();
  const blank = longestBlank(5000);
  assert.ok(blank <= 1000, `blank for ${blank} ms`);
  assert.notEqual(canvas.dataset.beat, beat);
});

test('the waiting phrase is wiped clear after everything drawn, in every frame', () => {
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    const stage = open(seed);
    let covered = 0;
    const look = () => { if (onCaption) covered++; };
    run(20_000, look);
    stage.leave();
    run(600, look);
    assert.equal(covered, 0, `seed ${seed}: ${covered} frames drew over the phrase`);
  }
});

test('five waits a few seconds apart open with at least 3 different routines', () => {
  const start = Date.parse('2026-01-01T08:00:00Z');
  for (const [width, height] of [[420, 520], [150, 500]]) {
    for (const apart of [1000, 2200, 7000]) {
      for (let burst = 0; burst < 40; burst++) {
        const recent = [];                       // what the chat panel carries from wait to wait
        const first = Array.from({ length: 5 }, (_, i) => {
          clock = 1000; frames = new Map(); size = { width, height };
          const stage = startStick(body, start + burst * 3_600_000 + i * apart, '', 'round', recent);
          const name = canvas.dataset.routine, used = Number(canvas.dataset.seed);
          stage.stop();
          startStick(body, used).stop();         // the recorded seed alone replays it
          assert.equal(canvas.dataset.routine, name);
          return name;
        });
        assert.ok(new Set(first).size >= 3, `${width}x${height} ${apart} ms burst ${burst}: ${first}`);
      }
    }
  }
});
