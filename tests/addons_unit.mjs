import assert from 'node:assert/strict';
import { toMarkdown, toSteps } from '../app/src/plan-text.js';
import { RULES } from '../app/src/rules.js';

const steps = toSteps({
  nodes: [{ id: 'a', data: { label: 'Build' } }, { id: 'b', data: { label: 'Check' } }],
  edges: [
    { sourceNodeID: 'a', targetNodeID: 'b', data: { onFail: 'Return the work.' } },
    { sourceNodeID: 'b', targetNodeID: 'a', data: { role: 'error' } },
  ],
});
const plan = toMarkdown('Example', steps);
const whys = plan.split('\n').filter((line) => line.includes('Ask why up to five times'));
assert.equal(whys.length, 3);
assert.equal(whys.filter((line) => /If (it does not pass|that fails)/.test(line)).length, 2);
assert.match(plan, /## Building this[\s\S]*test, code check or must-fix from the second checker/);
assert.doesNotMatch(toMarkdown('Example', steps, { simple: true }), /Ask why up to five times/);
assert.ok(RULES.length <= 6195);
console.log('PASS build failures use five whys and the main rules stay within 6,195 characters');

const { fieldOffers } = await import('../app/src/field-expert.js');
assert.deepEqual(fieldOffers([{ name: 'Take card payments' }]), ['card payments']);
assert.deepEqual(fieldOffers([{ name: 'Organize a bookshelf' }]), []);
assert.deepEqual(fieldOffers([{ name: 'Take a payment', proof: 'A receipt appears' }], ['online payments']), []);
assert.deepEqual(fieldOffers([{ name: 'Take payments', human: true }]), []);
console.log('PASS the expert scan finds payment work, skips plain plans and recognizes existing experts');

const { STEPS, CHECKS, COST_STEP, EXPERT_AT, KIT_PATH, after, guide, startPlanning, costCheckpoint } = await import('../app/src/planning.ts');
const { reviewKindsAt } = await import('../app/src/reviewer.js');
assert.deepEqual(STEPS.map((s) => s.n), Array.from({ length: 20 }, (_, i) => i + 1));
assert.equal(STEPS[COST_STEP - 2].name, 'Prove the pieces fit');
assert.equal(STEPS[COST_STEP].name, 'Draw the design');
assert.equal(after(7, true), COST_STEP);
assert.equal(after(COST_STEP, true), 9);
assert.equal(after(9, true), 11);
assert.equal(after(9, true, { money: true }), 10);
assert.equal(after(19, false), 20);
assert.match(guide({ ...startPlanning(), step: 20 }, {}), /Ready to run/);
assert.doesNotMatch(guide({ ...startPlanning(), step: 20 }, {}), /plan_step/);
assert.deepEqual([...new Set(CHECKS.map((c) => c.at))], [10, 17]);
assert.deepEqual(EXPERT_AT, [5, 9]);
assert.deepEqual(KIT_PATH.map((k) => k.at), [1, 3, 3, 9, 12, 15, 16]);
assert.deepEqual(reviewKindsAt(12), ['second']);
assert.deepEqual(reviewKindsAt(19), ['final']);
const cards = [{ name: 'Pack a box', proof: 'The lid closes', explanation: '' }];
const cost = costCheckpoint(cards, []);
assert.ok(cost.tokens > 0);
assert.ok(costCheckpoint([...cards, ...cards], []).tokens > cost.tokens);
assert.ok(costCheckpoint(cards, [{ tokens: { fresh: 4000, cacheRead: 10000, out: 500 } }]).tokens > cost.tokens);
assert.match(cost.prompt, /Pack a box: The lid closes/);
assert.match(cost.summary, /AI work/);
assert.doesNotMatch(cost.summary, /\d|tokens/);
console.log('PASS cost checkpoint is step 8, estimates plan work, and keeps later step behavior');

const buildBrief = (text) => text.split('## Building this\n')[1].split('\n## ')[0];
const brief = buildBrief(plan);
assert.ok(brief.length <= 680);
assert.match(brief, /only.*current task/i);
assert.match(brief, /long output.*log file/i);
assert.match(brief, /build-progress\.md.*checked.*next/i);
const other = toMarkdown('Example', steps.reverse(), { papers: ['tasks.md'] });
assert.equal(buildBrief(other).split('Use these documents')[0].trim(), brief.trim());
assert.ok(other.indexOf('## Building this') < other.indexOf('## Context'));
console.log('PASS the short build brief comes first and keeps fixed instructions ahead of plan details');
