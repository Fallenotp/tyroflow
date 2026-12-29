// The AI is told to make three checks itself before it calls a plan ready, with the planning guide on or off. (What it is told is tested here, not what a model then does.)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import './ts.mjs';
const { guide, startPlanning } = await import('../src/planning.ts');
const three = [/every step is connected to another step/, /no loose ideas are left/, /every handoff has a passing grade/];

test('with the guide off the AI is told to make the three checks once, before it calls the plan ready', () => {
  for (const step of [1, 8, 18, 19]) {
    const said = guide({ ...startPlanning(), step }, { no_path: true });
    three.forEach((x) => assert.match(said, x)); assert.match(said, /once/); assert.match(said, /ready/);
    assert.doesNotMatch(said, /Planning path|plan_step/, 'the path itself stays off');
    assert.match(said, /not .*(list|tick)/i, 'no tick list comes back');
  }
});

test('with the guide on it is told so at the last two steps, as before', () => {
  for (const step of [18, 19]) three.forEach((x) => assert.match(guide({ ...startPlanning(), step }, {}), x));
  assert.doesNotMatch(guide({ ...startPlanning(), step: 5 }, {}), three[2]);
});
