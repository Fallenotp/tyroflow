// The second look at step 18. A fresh outside reviewer (kind "vague") reads the
// request and the first paper and says whether anything is still too vague. The AI judges; nothing here decides what is vague.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { REVIEWS, REVIEW_SOUL, reviewKindsAt, reviewTask, readReview, vagueReviewCards, anchorIssues } from '../src/reviewer.js';

const source = (file) => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
const REQUEST = 'Make me an app that helps my team stay organised. It should be fast and easy to use.';
const PLAN = '[1] Idea: a shared task list for a small crew\n[2] Handoff: the list goes to the phone screen';
const PAPER = '## Verdict\nvague\n## Parts\n"my team" | who is not said | How many people?\n## Next question\nHow many people?';
const issue = (what, bad = 'serious', options = 'ask the person') => ({ n: 1, bad, what, options });

test('at step 18 the review kinds are final and vague; with no_vague_check only final, as today', () => {
  assert.deepEqual(reviewKindsAt(18, {}), ['final', 'vague']);
  assert.deepEqual(reviewKindsAt(18), ['final', 'vague']);
  assert.deepEqual(reviewKindsAt(18, { no_vague_check: true }), ['final']);
  assert.deepEqual(reviewKindsAt(18, { no_vague_check: false }), ['final', 'vague']);
  assert.equal(REVIEWS.vague.at, 18);
});

test('at every other step the kinds do not change, with or without the new switch', () => {
  const sw = { specialists: true, attack: true };
  for (const on of [{}, { no_vague_check: true }, sw, { ...sw, no_vague_check: true }]) {
    assert.deepEqual(reviewKindsAt(11, on), ['second']);
    assert.deepEqual(reviewKindsAt(9, on), on.specialists ? ['specialists'] : []);
    assert.deepEqual(reviewKindsAt(16, on), on.attack ? ['attack'] : []);
    for (const n of [1, 2, 3, 8, 10, 12, 17, 19]) assert.deepEqual(reviewKindsAt(n, on), [], `step ${n}`);
  }
});

test('the text of the second and final kinds, and the task they build, is exactly as before', () => {
  assert.equal(REVIEWS.second.standard, 'Could this design work as drawn? Check that every step has something leading into it and out of it, that each handoff says what is passed along, and that nothing the idea needs is missing.');
  assert.equal(REVIEWS.final.standard, 'Could someone who was not in the conversation carry this plan out from what is written? Check that every step is connected, every step has a proof a person could really check, every handoff has a passing grade, and no two parts disagree.');
  for (const kind of ['second', 'final']) assert.equal(reviewTask('CARDS', kind), `The plan (the steps on the beginner's chart, with what each hands to the next):\nCARDS\n\nWhat to check it against: ${REVIEWS[kind].standard}`);
});

test('the vague task holds the plan, the first message and the first paper, and limits the agent to words a builder would have to guess', () => {
  const task = reviewTask(vagueReviewCards(PLAN, REQUEST, PAPER), 'vague');
  for (const part of [PLAN, REQUEST, PAPER]) assert.ok(task.includes(part), part);
  assert.match(task, /guess/i);
  assert.match(task, /never the design|not the design|do not judge the design/i);
  assert.match(task, /quote/i);
  assert.match(task, /3 or more words|three or more words/i);
});

test('with no first paper the task says there was none', () => {
  for (const none of ['', undefined, null, '   ']) assert.match(reviewTask(vagueReviewCards(PLAN, REQUEST, none), 'vague'), /no (first )?(vagueness )?paper was written|there was no paper/i);
});

test('a long plan is cut from its end: the request and the first paper always reach the agent', () => {
  const task = reviewTask(vagueReviewCards('x'.repeat(400000), REQUEST, PAPER), 'vague');
  assert.ok(task.includes(REQUEST) && task.includes(PAPER));
});

test('the answer is read by the existing review reader', () => {
  const raw = `ISSUES\n1. [serious] The words "fast and easy to use" are not measured | Ask how fast\n\nVERDICT\nrevise\nOne part is still vague.`;
  const got = readReview(raw);
  assert.equal(got.ok, true);
  assert.equal(got.verdict, 'revise');
  assert.equal(got.issues.length, 1);
});

test('an issue is kept only when it quotes 3 or more words found in the plan or the request', () => {
  const kept = anchorIssues({ issues: [
    issue('The words "fast and easy to use" are not measured'),
    issue('The words "shared task list" are not said how big', 'worth fixing'),
    issue('Nobody says what organised means'),
    issue('"my team" is not said'),
    issue('The words "a spaceship dashboard" are not there'),
  ], verdict: 'revise', why: 'x' }, PLAN, REQUEST);
  assert.deepEqual(kept.issues.map((i) => i.what), ['The words "fast and easy to use" are not measured', 'The words "shared task list" are not said how big']);
  assert.equal(kept.dropped, 3);
});

test('the quote match ignores curly quotes, spacing and capital letters', () => {
  const kept = anchorIssues({ issues: [
    issue('The words \u201cFAST  and easy\nto use\u201d are not measured'),
    issue('The words \u2018helps my team\u2019 are loose', 'small', 'say who'),
    issue('The words \u201cit\u2019s not here\u201d are loose'),
  ], verdict: 'accept with notes', why: '' }, PLAN, REQUEST.replace('my team', 'my\u00a0team'));
  assert.deepEqual(kept.issues.map((i) => i.n), [1, 2]);
  assert.match(kept.issues[0].what, /FAST/);
});

test('a quote in the options text counts too, and at most 5 issues are kept, in order', () => {
  const many = Array.from({ length: 8 }, (_, i) => ({ n: i + 1, bad: 'small', what: `Problem ${i + 1}`, options: 'Quote "stay organised. It should" here' }));
  const kept = anchorIssues({ issues: many, verdict: 'accept with notes', why: '' }, PLAN, REQUEST);
  assert.deepEqual(kept.issues.map((i) => i.n), [1, 2, 3, 4, 5]);
  assert.equal(kept.dropped, 3);
});

test('when every issue is dropped a revise verdict is not left standing, and the reason says so', () => {
  const kept = anchorIssues({ issues: [issue('Nobody says what organised means')], verdict: 'revise', why: 'It is vague.' }, PLAN, REQUEST);
  assert.equal(kept.issues.length, 0);
  assert.equal(kept.verdict, 'accept with notes');
  assert.match(kept.why, /quote/i);
  const kept2 = anchorIssues({ issues: [], verdict: 'accept', why: 'Fine.' }, PLAN, REQUEST);
  assert.deepEqual([kept2.verdict, kept2.why, kept2.dropped], ['accept', 'Fine.', 0]);
});

test('anchoring holds no word list for vagueness: it reads the plan and request only to find a quote', () => {
  const text = source('src/reviewer.js');
  for (const w of ['maybe', 'whatever', 'stuff', 'somehow', 'sort of', 'kind of']) assert.doesNotMatch(text, new RegExp(`['"\`]${w}['"\`]`, 'i'), w);
});

test('the page runs the vague review through the same route, anchors the answer, and has the off switch', () => {
  const page = source('src/side-panels.tsx');
  assert.match(page, /import \{[^}]*\bvagueReviewCards\b[^}]*\} from '\.\/reviewer\.js'/);
  assert.match(page, /import \{[^}]*\banchorIssues\b[^}]*\} from '\.\/reviewer\.js'/);
  assert.match(page, /kind === 'vague'/);
  assert.match(page, /vagueReviewCards\(/);
  assert.match(page, /anchorIssues\(/);
  assert.match(page, /vague_first/);
  assert.match(page, /testid="set-vague-check" on=\{!rec\.switches\.no_vague_check\} set=\{\(v\) => log\('planning\.switch', \{ id: 'no_vague_check', on: !v \}\)\}/);
  assert.match(page, /\/api\/review/);
});

test('the helper route takes the extra text as it is: it still builds the task with reviewTask(cards, kind) and checks the kind list', () => {
  const server = source('helper/server.mjs');
  assert.match(server, /if \(!REVIEWS\[kind\]\) return \{ ok: false, error: 'unknown kind of review' \}/);
  assert.match(server, /const task = reviewTask\(cards, kind\);/);
});

test('the soul and the type file still describe the reviewer', () => {
  assert.match(REVIEW_SOUL, /outside reviewer/);
  assert.match(source('src/reviewer.d.ts'), /vagueReviewCards/);
  assert.match(source('src/reviewer.d.ts'), /anchorIssues/);
});
