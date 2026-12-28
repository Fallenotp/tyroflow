import './ts.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
const { startPlanning } = await import('../src/planning.ts');
const { takePaper, takeSharpen, UNREAD_SHARPEN, skillDue, skillGuide, skillHolds, drawingHeld } = await import('../src/idea-skills.ts');
const { SHARPEN } = await import('../src/skills/sharpen.ts');

const at = (step) => ({ ...startPlanning(), step });
const answer = ['## A top professional would also', 'Test the recipes with a real cook.', '## Raw material', 'The handwritten cards.', '## Methods and tools', 'Card sorting.', '## What would show it is right', 'A guest cooks one unaided.', '## Rewritten request', 'Build a recipe box the whole house can cook from.'].join('\n');

for (const run of [1, 2, 3]) test(`run ${run} of 3: four answers and the rewritten request come before the drawing`, () => {
  const papers = {};
  assert.equal(skillDue(at(8), {}, papers), 'sharpened');
  assert.match(skillGuide(at(8), {}, papers), /Before you draw/);
  assert.ok(skillGuide(at(8), {}, papers).includes(SHARPEN));
  assert.equal(drawingHeld({ op: 'add_box' }, skillDue(at(8), {}, papers)), true);
  assert.equal(skillHolds(at(8), {}, papers, 9), true);
  const got = takePaper('sharpened', answer);
  assert.equal(got.ok, true);
  papers.sharpened = got.text;
  for (const h of ['A top professional would also', 'Raw material', 'Methods and tools', 'What would show it is right', 'Rewritten request']) assert.ok(papers.sharpened.includes(h), h);
  assert.equal(drawingHeld({ op: 'add_box' }, skillDue(at(8), {}, papers)), false);
  assert.equal(skillHolds(at(8), {}, papers, 9), false);
  assert.match(skillGuide(at(8), {}, papers), /Build a recipe box/);
});
test('an answer with one of the five missing or empty does not count', () => {
  for (const h of ['## Raw material', '## Rewritten request']) assert.equal(takePaper('sharpened', answer.replace(h, '## Other')).ok, false);
  assert.equal(takePaper('sharpened', answer.replace('Card sorting.', '')).ok, false);
});
test('not before step 8, not with planning off, and jumping past step 8 is held', () => {
  assert.equal(skillDue(at(5), {}, {}), null);
  assert.equal(skillDue(at(8), { no_path: true }, {}), null);
  assert.equal(skillHolds(at(5), {}, {}, 10), true);
  assert.equal(skillHolds(at(12), {}, {}, 13), false);
});
test('it ships on, and with no_sharpen set the app answers as before', () => {
  const off = { no_sharpen: true };
  assert.equal(skillDue(at(8), {}, {}), 'sharpened');
  assert.equal(skillDue(at(8), off, {}), null);
  assert.equal(skillGuide(at(8), off, {}), '');
  assert.equal(skillGuide(at(9), off, { sharpened: 'x' }), '');
  assert.equal(drawingHeld({ op: 'add_box' }, skillDue(at(8), off, {})), false);
  assert.equal(skillHolds(at(8), off, {}, 9), false);
  assert.equal(skillDue(at(8), { no_reframe: true }, {}), 'sharpened');
});
test('an answer that cannot be read is said so once and lets the drawing go ahead', () => {
  const bad = answer.replace('## Raw material', '## Other');
  assert.equal(takePaper('sharpened', bad).ok, false);
  const got = takeSharpen(bad);
  assert.equal(got.name, 'sharpen_unread');
  assert.equal(got.note, UNREAD_SHARPEN);
  assert.match(UNREAD_SHARPEN, /could not read/);
  const papers = { [got.name]: got.text };
  assert.equal(skillDue(at(8), {}, papers), null);
  assert.equal(drawingHeld({ op: 'add_box' }, skillDue(at(8), {}, papers)), false);
  assert.equal(skillHolds(at(8), {}, papers, 9), false);
  assert.equal(skillGuide(at(8), {}, papers), '');
  const good = takeSharpen(answer);
  assert.deepEqual([good.name, good.note], ['sharpened', '']);
});
test('the skill file is the skill body, byte for byte', () => {
  assert.equal(createHash('sha256').update(SHARPEN).digest('hex'), '59a1f904828863883727f52dcd4c83c30f4e5eade5141ec491de84bd345b8867');
  const src = process.env.SHARPEN_SKILL_FILE || '';
  if (existsSync(src)) assert.equal(SHARPEN, readFileSync(src, 'utf8').split('\n---\n').slice(1).join('\n---\n').replace(/^\n+/, ''));
});
