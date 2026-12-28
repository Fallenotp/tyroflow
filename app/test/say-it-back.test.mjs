import './ts.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
const { STEPS, guide, hearAnswer, heldAt, startPlanning } = await import('../src/planning.ts');
const { replay, planningOf } = await import('../src/record.ts');

const ask = 'So you want a way to share recipes at home. Is that right?';
const at3 = { t: 1, type: 'planning.step', plan: 'first', step: 3 };
// the person answers; the app records what it heard; then the AI asks to move to step 4
const after = (answer, lastAi = ask) => {
  const events = [at3];
  const heard = hearAnswer(planningOf(replay(events)), lastAi, answer);
  if (heard !== null) events.push({ t: 2, type: 'planning.agree', plan: 'first', yes: heard });
  return planningOf(replay(events));
};

test('"no" keeps the talk at step 3', () => assert.equal(heldAt(after('no'), 4), true));
test('"yes" lets it go on', () => {
  for (const yes of ['yes', 'Yes.', 'Yes, that’s right!', 'correct', 'That is right']) assert.equal(heldAt(after(yes), 4), false, yes);
});
test('a yes with a change in it is not a yes', () => {
  for (const no of ['yes but it is for my club', 'not quite', 'right, except the sharing', 'what?']) assert.equal(heldAt(after(no), 4), true, no);
});
test('a yes to some other question is not a yes to the summary', () => assert.equal(heldAt(after('yes', 'Is it only for you?'), 4), true));
test('jumping ahead from step 1 is held too; earlier steps and plans already further on are not', () => {
  assert.equal(heldAt(startPlanning(), 8), true);
  assert.equal(heldAt(startPlanning(), 3), false);
  assert.equal(heldAt({ ...startPlanning(), step: 8 }, 9), false);
});
test('going back to the interview asks for a fresh yes', () => {
  const p = planningOf(replay([at3, { t: 2, type: 'planning.agree', plan: 'first', yes: true }, { t: 3, type: 'planning.step', plan: 'first', step: 2 }]));
  assert.equal(heldAt(p, 4), true);
});
test('steps 1 and 3 tell the AI to say the idea back and wait', () => {
  for (const n of [1, 3]) assert.match(STEPS[n - 1].tell, /your own words.*"Is that right\?"/);
  const waiting = guide({ ...startPlanning(), step: 3 }, {});
  assert.doesNotMatch(waiting, /"op":"plan_step"/);
  assert.match(guide({ ...startPlanning(), step: 3, agreed: true }, {}), /"op":"plan_step","to":4/);
});
