import './ts.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const { takeVagueness, takeRewrite, takeVague, vagueDue, vagueGuide, vagueHolds, vagueWalking, UNREAD_VAGUE } = await import('../src/vague.ts');
const { startPlanning } = await import('../src/planning.ts');
const { skillDue, skillGuide, skillHolds, drawingHeld, sayBack, answersTo, shownReframe, REFRAMED_LINE } = await import('../src/idea-skills.ts');
const { hearAnswer } = await import('../src/planning.ts');
const { REFRAME } = await import('../src/skills/reframe.ts');
const { SHARPEN } = await import('../src/skills/sharpen.ts');

// Two worked examples (made-up requests).
const CLEAR_REQ = "I want a web page that shows today's tide times for Pebble Harbour, for fishermen who check on their phone before dawn. It is done when the page loads in under two seconds and shows the next four high and low tides.";
const VAGUE_REQ = 'Make me an app that helps my team stay organised.';

const paper = (verdict, parts, next) => ['## Verdict', verdict, '## Parts', ...parts, '## Next question', next].join('\n');
const clearPaper = paper('clear', ['none'], 'none');
const Q1 = 'How many people are on your team, and what do they each do?';
const Q2 = 'What goes wrong now that you want this to fix?';
const Q3 = 'Will people use it on a phone, a computer, or both?';
const L1 = `"my team" | who and how many are not said | ${Q1}`;
const L2 = `"stay organised" | what goes wrong today is not said | ${Q2}`;
const L3 = `"an app" | where it runs is not said | ${Q3}`;
const vaguePaper = (lines = [L1, L2, L3], next) => paper('vague', lines, next ?? lines[0]?.split(' | ')[2] ?? 'none');

test('a well-formed clear answer is accepted with no parts and no next question', () => {
  const got = takeVagueness(clearPaper, CLEAR_REQ);
  assert.equal(got.ok, true);
  assert.equal(got.verdict, 'clear');
  assert.deepEqual(got.parts, []);
  assert.equal(got.next, '');
});

test('a well-formed vague answer is accepted and the parts come back as quote, missing, question', () => {
  const got = takeVagueness(vaguePaper(), VAGUE_REQ);
  assert.equal(got.ok, true);
  assert.equal(got.verdict, 'vague');
  assert.deepEqual(got.parts, [
    { quote: 'my team', missing: 'who and how many are not said', question: Q1 },
    { quote: 'stay organised', missing: 'what goes wrong today is not said', question: Q2 },
    { quote: 'an app', missing: 'where it runs is not said', question: Q3 },
  ]);
  assert.equal(got.next, Q1);
});

test('the quote match ignores case, extra spaces and curly quotes, and a bullet before a part is fine', () => {
  const req = 'Make me an   APP that helps the team’s     people.';
  const lines = [`- "an app" | where it runs is not said | ${Q3}`, `2. “team's people” | who is not said | ${Q1}`];
  const got = takeVagueness(vaguePaper(lines, Q3), req);
  assert.equal(got.ok, true);
  assert.deepEqual(got.parts.map((p) => p.quote), ['an app', "team's people"]);
});

test('an answer is refused when a quote is not in the request', () => {
  const got = takeVagueness(vaguePaper([`"my budget" | how much is not said | How much can you spend?`]), VAGUE_REQ);
  assert.equal(got.ok, false);
  assert.match(got.reason, /my budget/);
  assert.match(got.reason, /request/);
});

test('an answer is refused when the verdict is neither word, or the heading is missing', () => {
  for (const v of ['maybe', 'clear.', 'unclear', '']) assert.equal(takeVagueness(paper(v, ['none'], 'none'), CLEAR_REQ).ok, false, v);
  assert.equal(takeVagueness(clearPaper.replace('## Verdict', '## Other'), CLEAR_REQ).ok, false);
  assert.equal(takeVagueness(clearPaper.replace('## Next question', '## Other'), CLEAR_REQ).ok, false);
  assert.equal(takeVagueness('', CLEAR_REQ).ok, false);
  assert.equal(takeVagueness(undefined, CLEAR_REQ).ok, false);
});

test('a vague answer with 0 parts or 5 parts is refused, 1 and 4 are accepted', () => {
  assert.equal(takeVagueness(paper('vague', ['none'], 'none'), VAGUE_REQ).ok, false);
  const req = 'one two three four five six';
  const line = (w, i) => `"${w}" | thing ${i} is not said | Which ${w} do you mean?`;
  const five = ['one', 'two', 'three', 'four', 'five'].map(line);
  assert.equal(takeVagueness(vaguePaper(five), req).ok, false);
  assert.equal(takeVagueness(vaguePaper(five.slice(0, 4)), req).ok, true);
  assert.equal(takeVagueness(vaguePaper(five.slice(0, 1)), req).ok, true);
});

test('a question must have exactly one question mark and end with it', () => {
  const bad = ['How many people', 'How many people? And what do they do?', 'How many people? Tell me', 'What? ?'];
  for (const q of bad) assert.equal(takeVagueness(vaguePaper([`"my team" | who is not said | ${q}`], q), VAGUE_REQ).ok, false, q);
  const good = `"my team" | who is not said | How many people?`;
  assert.equal(takeVagueness(vaguePaper([good]), VAGUE_REQ).ok, true);
});

test('Next question must equal the first part’s question', () => {
  const got = takeVagueness(vaguePaper([L1, L2], Q2), VAGUE_REQ);
  assert.equal(got.ok, false);
  assert.match(got.reason, /next question/i);
  assert.equal(takeVagueness(vaguePaper([L1, L2], 'none'), VAGUE_REQ).ok, false);
});

test('a clear answer that lists parts, or names a next question, is refused', () => {
  assert.equal(takeVagueness(paper('clear', [L1], Q1), VAGUE_REQ).ok, false);
  assert.equal(takeVagueness(paper('clear', ['none'], Q1), VAGUE_REQ).ok, false);
});

test('length limits: quote 3 to 120, missing and question 1 to 140', () => {
  const req = `ab ${'x'.repeat(130)}`;
  assert.equal(takeVagueness(vaguePaper([`"ab" | who is not said | ${Q1}`]), req).ok, false);
  assert.equal(takeVagueness(vaguePaper([`"${'x'.repeat(121)}" | who is not said | ${Q1}`]), req).ok, false);
  assert.equal(takeVagueness(vaguePaper([`"${'x'.repeat(120)}" | who is not said | ${Q1}`]), req).ok, true);
  assert.equal(takeVagueness(vaguePaper([`"my team" | ${'m'.repeat(141)} | ${Q1}`]), VAGUE_REQ).ok, false);
  assert.equal(takeVagueness(vaguePaper([`"my team" | ${'m'.repeat(140)} | ${Q1}`]), VAGUE_REQ).ok, true);
  const long = `${'q'.repeat(140)}?`;
  assert.equal(takeVagueness(vaguePaper([`"my team" | who is not said | ${long}`]), VAGUE_REQ).ok, false);
  assert.equal(takeVagueness(vaguePaper([`"my team" | | ${Q1}`]), VAGUE_REQ).ok, false);
  assert.equal(takeVagueness(vaguePaper(['my team | who is not said | ' + Q1]), VAGUE_REQ).ok, false);
  assert.equal(takeVagueness(vaguePaper([`"my team" | who | is not said | ${Q1}`]), VAGUE_REQ).ok, false);
});

test('the parser takes the AI’s word: it holds no idea of its own about what is vague', () => {
  // an obviously hedged request, called clear by the AI: accepted. A precise request, called vague with a real quote: accepted.
  assert.equal(takeVagueness(clearPaper, 'maybe some stuff or something, whatever').ok, true);
  const got = takeVagueness(vaguePaper([`"the next four high and low tides" | which tides is not said | Which tides do you want?`]), CLEAR_REQ);
  assert.equal(got.ok, true);
  const src = readFileSync(new URL('../src/vague.ts', import.meta.url), 'utf8');
  for (const w of ['maybe', 'something', 'whatever', 'stuff', 'somehow']) assert.equal(src.includes(w), false, w);
});

test('a rewrite with fewer parts is accepted, not stuck; a rewrite that says clear ends the walk', () => {
  const first = takeVagueness(vaguePaper(), VAGUE_REQ);
  const next = takeRewrite(vaguePaper([L2, L3]), VAGUE_REQ, first.parts);
  assert.equal(next.ok, true);
  assert.equal(next.stuck, false);
  assert.deepEqual(next.parts.map((p) => p.quote), ['stay organised', 'an app']);
  assert.equal(next.next, Q2);
  const done = takeRewrite(clearPaper, VAGUE_REQ, next.parts);
  assert.equal(done.ok, true);
  assert.equal(done.stuck, false);
  assert.deepEqual(done.parts, []);
});

test('a rewrite with the same parts as the one before it is reported as stuck, even if reworded', () => {
  const first = takeVagueness(vaguePaper(), VAGUE_REQ);
  const same = takeRewrite(vaguePaper(), VAGUE_REQ, first.parts);
  assert.equal(same.ok, true);
  assert.equal(same.stuck, true);
  const reworded = takeRewrite(vaguePaper([`"my team" | who is not said | Who is on your team?`, L2, L3]), VAGUE_REQ, first.parts);
  assert.equal(reworded.ok, true);
  assert.equal(reworded.stuck, true);
});

test('a rewrite is refused when it holds a quote the first paper did not have, or brings a closed part back', () => {
  const first = takeVagueness(vaguePaper([L1, L2]), VAGUE_REQ);
  const fresh = takeRewrite(vaguePaper([L2, L3]), VAGUE_REQ, first.parts);
  assert.equal(fresh.ok, false);
  assert.match(fresh.reason, /an app/);
  const second = takeRewrite(vaguePaper([L2]), VAGUE_REQ, first.parts);
  assert.equal(second.ok, true);
  const back = takeRewrite(vaguePaper([L1, L2]), VAGUE_REQ, second.parts);
  assert.equal(back.ok, false);
});

test('a rewrite still has to be well formed', () => {
  const first = takeVagueness(vaguePaper(), VAGUE_REQ);
  assert.equal(takeRewrite(vaguePaper([L2], Q1), VAGUE_REQ, first.parts).ok, false);
  assert.equal(takeRewrite('nonsense', VAGUE_REQ, first.parts).ok, false);
});

test('it is pure: same input, same answer, and inputs are not changed', () => {
  const first = takeVagueness(vaguePaper(), VAGUE_REQ);
  const frozen = Object.freeze(first.parts.map((p) => Object.freeze({ ...p })));
  const a = takeRewrite(vaguePaper([L2, L3]), VAGUE_REQ, frozen);
  const b = takeRewrite(vaguePaper([L2, L3]), VAGUE_REQ, frozen);
  assert.deepEqual(a, b);
  assert.deepEqual(takeVagueness(vaguePaper(), VAGUE_REQ), first);
});

// ---- the walk at steps 1 and 2 ----
const at = (step) => ({ ...startPlanning(), step });
const STEPS = Array.from({ length: 19 }, (_, i) => i + 1);
// what the page does with the sets that takeVague hands back: an empty text takes the name away (record.ts, paper.set)
const apply = (papers, sets) => { const out = { ...papers }; for (const [k, v] of Object.entries(sets)) { if (v) out[k] = v; else delete out[k]; } return out; };
const firstPapers = () => apply({}, takeVague(vaguePaper(), VAGUE_REQ, {}).sets);

test('step 1 with no paper yet asks the AI for one, before it says the idea back; no other step asks anything', () => {
  assert.equal(vagueDue(at(1), {}, {}), true);
  const guide = vagueGuide(at(1), {}, {});
  assert.match(guide, /PAPER vagueness:/);
  assert.match(guide, /before you say the idea back/i);
  assert.match(guide, /## Verdict/);
  assert.match(guide, /## Parts/);
  assert.match(guide, /## Next question/);
  assert.match(skillGuide(at(1), {}, {}), /PAPER vagueness:/);
  for (const n of STEPS.filter((n) => n !== 1)) { assert.equal(vagueDue(at(n), {}, {}), false, `due at ${n}`); assert.equal(vagueGuide(at(n), {}, {}), '', `guide at ${n}`); }
  assert.equal(vagueGuide(at(1), {}, firstPapers()), '');
  assert.equal(vagueGuide(at(1), {}, { vague_unread: 'unread' }), '');
});

test('the first accepted paper is stored once, with a copy as vague_first; a clear one also ends the walk', () => {
  const vague = takeVague(vaguePaper(), VAGUE_REQ, {});
  assert.equal(vague.note, '');
  assert.equal(vague.sets.vagueness, vaguePaper());
  assert.equal(vague.sets.vague_first, vaguePaper());
  assert.equal(vague.sets.vague_unread, undefined);
  assert.equal(vague.sets.vague_released, undefined);
  const clear = takeVague(clearPaper, CLEAR_REQ, {});
  assert.equal(clear.sets.vague_first, clearPaper);
  assert.equal(clear.sets.vague_released, '1');
  // vague_first is copied once: a later paper never writes it again
  assert.equal(takeVague(vaguePaper([L2, L3]), VAGUE_REQ, firstPapers()).sets.vague_first, undefined);
});

test('a paper that cannot be read is recorded once as unread, the person is told one plain line, and the walk never starts', () => {
  const got = takeVague(vaguePaper([`"my budget" | how much is not said | How much can you spend?`]), VAGUE_REQ, {});
  assert.deepEqual(got.sets, { vague_unread: 'unread' });
  assert.equal(got.note, UNREAD_VAGUE);
  assert.match(UNREAD_VAGUE, /could not read/);
  assert.equal(UNREAD_VAGUE.includes('\n'), false);
  const papers = apply({}, got.sets);
  assert.equal(vagueWalking(papers), false);
  assert.equal(vagueHolds(at(2), {}, papers, 3), false);
  assert.equal(vagueGuide(at(2), {}, papers), '');
  assert.equal(vagueDue(at(1), {}, papers), false);
  // once the walk is over a late paper changes nothing
  assert.deepEqual(takeVague(vaguePaper(), VAGUE_REQ, papers), { sets: {}, note: '' });
});

test('step 2 gives the AI exactly one question: the first remaining part’s, and says how the paper is written again', () => {
  const guide = vagueGuide(at(2), {}, firstPapers());
  assert.ok(guide.includes(Q1));
  assert.equal(guide.includes(Q2) || guide.includes(Q3), false);
  assert.equal(guide.split(Q1).length, 2);
  assert.match(guide, /one question/i);
  assert.match(guide, /write the paper again/i);
  assert.match(guide, /without that part/i);
  assert.match(guide, /I don't know/);
  assert.match(guide, /skip/i);
  assert.match(guide, /PAPER vagueness:/);
  assert.equal(skillGuide(at(2), {}, firstPapers()), guide);
  // not asked at other steps
  for (const n of STEPS.filter((n) => n !== 2)) assert.equal(vagueGuide(at(n), {}, firstPapers()), '', `guide at ${n}`);
});

test('the path cannot leave step 2 while parts remain, until the walk is released', () => {
  const papers = firstPapers();
  assert.equal(vagueWalking(papers), true);
  assert.equal(vagueHolds(at(2), {}, papers, 3), true);
  assert.equal(skillHolds(at(2), {}, papers, 3), true);
  assert.equal(skillHolds(at(1), {}, papers, 3), true);
  assert.equal(vagueHolds(at(2), {}, papers, 2), false);
  assert.equal(vagueHolds(at(3), {}, papers, 4), false);
  assert.equal(skillHolds(at(3), { no_reframe: true }, papers, 4), false);
  assert.equal(vagueHolds(at(2), {}, { ...papers, vague_released: '1' }, 3), false);
  assert.equal(skillHolds(at(2), { no_reframe: true }, { ...papers, vague_released: '1' }, 3), false);
  assert.equal(vagueHolds(at(2), {}, apply(papers, takeVague(clearPaper, VAGUE_REQ, papers).sets), 3), false);
});

test('a walk: each answer closes a part, the next question comes up, and the hold lifts when none remain', () => {
  let papers = firstPapers();
  assert.ok(vagueGuide(at(2), {}, papers).includes(Q1));
  let got = takeVague(vaguePaper([L2, L3]), VAGUE_REQ, papers); papers = apply(papers, got.sets);
  assert.equal(got.note, '');
  assert.ok(vagueGuide(at(2), {}, papers).includes(Q2));
  assert.equal(vagueHolds(at(2), {}, papers, 3), true);
  got = takeVague(vaguePaper([L3]), VAGUE_REQ, papers); papers = apply(papers, got.sets);
  assert.ok(vagueGuide(at(2), {}, papers).includes(Q3));
  got = takeVague(clearPaper, VAGUE_REQ, papers); papers = apply(papers, got.sets);
  assert.equal(got.sets.vague_released, '1');
  assert.equal(vagueWalking(papers), false);
  assert.equal(vagueGuide(at(2), {}, papers), '');
  assert.equal(vagueHolds(at(2), {}, papers, 3), false);
  assert.equal(papers.vague_first, vaguePaper());
});

test('the walk is released after two unchanged rewrites in a row; a rewrite that moves on starts the count again', () => {
  let papers = firstPapers();
  let got = takeVague(vaguePaper(), VAGUE_REQ, papers); papers = apply(papers, got.sets);
  assert.equal(got.sets.vague_stuck, '1');
  assert.equal(got.sets.vague_released, undefined);
  assert.equal(vagueHolds(at(2), {}, papers, 3), true);
  got = takeVague(vaguePaper([L2, L3]), VAGUE_REQ, papers); papers = apply(papers, got.sets);
  assert.equal(got.sets.vague_stuck, '', 'progress takes the count away');
  assert.equal(papers.vague_stuck, undefined);
  got = takeVague(vaguePaper([L2, L3]), VAGUE_REQ, papers); papers = apply(papers, got.sets);
  assert.equal(vagueHolds(at(2), {}, papers, 3), true);
  got = takeVague(vaguePaper([L2, L3]), VAGUE_REQ, papers); papers = apply(papers, got.sets);
  assert.equal(got.sets.vague_released, '1');
  assert.equal(vagueHolds(at(2), {}, papers, 3), false);
  assert.equal(vagueGuide(at(2), {}, papers), '');
});

test('a rewrite that adds a part, or cannot be read, ends the walk as unread', () => {
  const papers = apply({}, takeVague(vaguePaper([L1, L2]), VAGUE_REQ, {}).sets);
  for (const bad of [vaguePaper([L2, L3]), 'nonsense']) {
    const got = takeVague(bad, VAGUE_REQ, papers);
    assert.deepEqual(got.sets, { vague_unread: 'unread' });
    assert.equal(got.note, UNREAD_VAGUE);
    assert.equal(vagueHolds(at(2), {}, apply(papers, got.sets), 3), false);
  }
});

test('with no_vague or no_path set, every function answers as it did before, at every step from 1 to 19', () => {
  const walking = firstPapers();
  for (const off of [{ no_vague: true }, { no_path: true }]) for (const n of STEPS) {
    for (const papers of [{}, walking]) {
      assert.equal(vagueDue(at(n), off, papers), false, `due ${n}`);
      assert.equal(vagueGuide(at(n), off, papers), '', `guide ${n}`);
      assert.equal(vagueHolds(at(n), off, papers, 19), false, `holds ${n}`);
    }
    // the answers of the older functions do not depend on the new paper at all
    assert.equal(skillGuide(at(n), off, walking), skillGuide(at(n), off, {}), `skillGuide ${n}`);
    assert.equal(skillDue(at(n), off, walking), skillDue(at(n), off, {}), `skillDue ${n}`);
    for (const to of [n, n + 1, 19]) assert.equal(skillHolds(at(n), off, walking, to), skillHolds(at(n), off, {}, to), `skillHolds ${n}->${to}`);
    assert.equal(drawingHeld({ op: 'add_box' }, skillDue(at(n), off, walking)), drawingHeld({ op: 'add_box' }, skillDue(at(n), off, {})));
  }
  // no_vague alone leaves reframe and sharpen exactly as they were
  assert.equal(skillDue(at(3), { no_vague: true }, {}), 'reframed');
  assert.equal(skillDue(at(8), { no_vague: true }, {}), 'sharpened');
  assert.equal(skillHolds(at(2), { no_vague: true }, walking, 3), skillHolds(at(2), { no_vague: true }, {}, 3));
  assert.equal(skillGuide(at(1), { no_vague: true }, {}), '');
  assert.equal(skillGuide(at(2), { no_vague: true }, {}), '');
});

// A clear first paper now skips reframe, so steps 2 and 3 differ from the no-paper case on purpose (tested below).
test('a clear paper changes nothing: the guide, the holds and the drawing hold are the same as with no paper at steps 4 to 19', () => {
  const clear = apply({}, takeVague(clearPaper, CLEAR_REQ, {}).sets);
  for (const n of STEPS.filter((n) => n > 3)) {
    assert.equal(skillGuide(at(n), {}, clear), skillGuide(at(n), {}, {}), `guide ${n}`);
    assert.equal(skillDue(at(n), {}, clear), skillDue(at(n), {}, {}), `due ${n}`);
    for (const to of [n + 1, 19]) assert.equal(skillHolds(at(n), {}, clear, to), skillHolds(at(n), {}, {}, to), `holds ${n}->${to}`);
  }
  assert.equal(skillGuide(at(1), {}, clear), '');
  assert.equal(skillGuide(at(2), {}, clear), skillGuide(at(2), {}, {}));
});

// ---- reframe and sharpen on the unclear parts only ----
const focusLine = (text) => text.split('\n').filter((l) => /^Work only on these quoted parts/.test(l));
const clearFirst = () => apply({}, takeVague(clearPaper, CLEAR_REQ, {}).sets);
const chat = [
  { who: 'you', text: VAGUE_REQ },
  { who: 'ai', text: `So you want a team organiser. ${Q1}` },
  { who: 'you', text: 'Six people, two drivers and four packers.' },
  { who: 'ai', text: `Thanks. ${Q2}` },
  { who: 'you', text: 'skip' },
];

test('first verdict clear: reframe is not due at step 3, nothing holds for it, and sharpen at step 8 is exactly as today', () => {
  const clear = clearFirst();
  assert.equal(skillDue(at(3), {}, clear), null);
  assert.equal(skillGuide(at(3), {}, clear), '');
  assert.equal(skillHolds(at(3), {}, clear, 4), false);
  assert.equal(skillHolds(at(2), {}, clear, 8), false);
  assert.equal(sayBack(at(3), {}, clear, 'So it is a tide page. Is that right?', 'yes'), hearAnswer(at(3), 'So it is a tide page. Is that right?', 'yes'));
  assert.equal(skillDue(at(8), {}, clear), 'sharpened');
  assert.equal(skillGuide(at(8), {}, clear, chat), skillGuide(at(8), {}, {}));
  assert.equal(skillHolds(at(8), {}, clear, 9), skillHolds(at(8), {}, {}, 9));
});

test('first verdict vague: reframe is still due, the guide holds the whole skill text, and one added line before it names the quoted parts', () => {
  const papers = firstPapers(), today = skillGuide(at(3), {}, {});
  assert.equal(skillDue(at(3), {}, papers), 'reframed');
  assert.equal(skillHolds(at(3), {}, papers, 4), true);
  const guide = skillGuide(at(3), {}, papers, chat), line = focusLine(guide);
  assert.equal(line.length, 1);
  for (const q of ['my team', 'stay organised', 'an app']) assert.ok(line[0].includes(`"${q}"`), q);
  assert.ok(guide.includes(REFRAME));
  assert.ok(guide.indexOf(line[0]) < guide.indexOf(REFRAME), 'the focus line comes before the skill text');
  assert.equal(guide.replace(`\n${line[0]}`, ''), today, 'taking the one line out gives today\'s guide');
});

test('first verdict vague: sharpen at step 8 is told the quoted parts and the answers, and the skill text is whole', () => {
  const papers = firstPapers(), today = skillGuide(at(8), {}, {});
  const guide = skillGuide(at(8), {}, papers, chat), line = focusLine(guide);
  assert.equal(line.length, 1);
  assert.ok(line[0].includes('"my team"') && line[0].includes('Six people, two drivers and four packers.'));
  assert.ok(line[0].includes('"stay organised"') && line[0].includes('skip'));
  assert.match(line[0], /"an app"[^"]*no answer/i);
  assert.ok(guide.includes(SHARPEN));
  assert.ok(guide.indexOf(line[0]) < guide.indexOf(SHARPEN));
  assert.equal(guide.replace(`\n${line[0]}`, ''), today);
  assert.equal(skillDue(at(8), {}, papers), 'sharpened');
  assert.equal(drawingHeld({ op: 'add_box' }, skillDue(at(8), {}, papers)), true);
});

test('answersTo pairs each part with the person\'s next message after the AI asked it, and says so when there is none', () => {
  const parts = takeVagueness(vaguePaper(), VAGUE_REQ).parts;
  assert.deepEqual(answersTo(parts, chat), ['Six people, two drivers and four packers.', 'skip', null]);
  assert.deepEqual(answersTo(parts, []), [null, null, null]);
  assert.deepEqual(answersTo(parts, [{ who: 'ai', text: Q1 }]), [null, null, null]);
});

test('first verdict unread or missing: both skills behave exactly as today', () => {
  for (const papers of [{}, { vague_unread: 'unread' }, { vague_first: 'nonsense' }]) {
    for (const n of STEPS) {
      if (n > 1) assert.equal(skillGuide(at(n), {}, papers, chat), skillGuide(at(n), {}, {}), `guide ${n}`); // step 1 belongs to the walk
      assert.equal(skillDue(at(n), {}, papers), skillDue(at(n), {}, {}), `due ${n}`);
      for (const to of [n + 1, 19]) assert.equal(skillHolds(at(n), {}, papers, to), skillHolds(at(n), {}, {}, to), `holds ${n}->${to}`);
    }
    assert.equal(skillDue(at(3), {}, papers), 'reframed');
  }
});

test('with no_vague or no_path set, a vague first paper changes neither skill; a clear one does not skip reframe', () => {
  const vague = firstPapers(), clear = clearFirst();
  for (const off of [{ no_vague: true }, { no_path: true }]) for (const n of STEPS) {
    assert.equal(skillGuide(at(n), off, vague, chat), skillGuide(at(n), off, {}), `vague guide ${n}`);
    assert.equal(skillGuide(at(n), off, clear, chat), skillGuide(at(n), off, {}), `clear guide ${n}`);
    assert.equal(skillDue(at(n), off, clear), skillDue(at(n), off, {}), `clear due ${n}`);
    for (const to of [n + 1, 19]) assert.equal(skillHolds(at(n), off, clear, to), skillHolds(at(n), off, {}, to), `clear holds ${n}->${to}`);
  }
  assert.equal(skillDue(at(3), { no_vague: true }, clear), 'reframed');
  assert.equal(shownReframe({ no_vague: true }, vague, 'WORDS'), 'WORDS');
});

test('a focused reframe shows the person one plain line; every other case shows the paper as today', () => {
  const words = '## Words\n- term: meaning. https://x.test/1';
  assert.equal(shownReframe({}, firstPapers(), words), REFRAMED_LINE);
  assert.ok(!/https?:|term|\n/.test(REFRAMED_LINE));
  for (const papers of [{}, clearFirst(), { vague_unread: 'unread' }]) assert.equal(shownReframe({}, papers, words), words);
  for (const off of [{ no_vague: true }, { no_path: true }]) assert.equal(shownReframe(off, firstPapers(), words), words);
});

test('the page hands the chat to the skill guide and shows a focused reframe through shownReframe; the skill texts are untouched', () => {
  const page = readFileSync(new URL('../src/side-panels.tsx', import.meta.url), 'utf8');
  assert.ok(/skillGuide\(planningOf\(currentState\(\)\), rec\.switches \|\| \{\}, papersOf\(currentState\(\)\), rec\.chat\)/.test(page), 'skillGuide is given the chat');
  assert.ok(/shownReframe\(/.test(page), 'a focused reframe goes through shownReframe');
  assert.ok(/import \{[^}]*\bshownReframe\b[^}]*\} from '\.\/idea-skills'/.test(page), 'shownReframe is imported from idea-skills');
});
