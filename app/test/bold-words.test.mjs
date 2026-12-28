import test from 'node:test';
import assert from 'node:assert/strict';
const { boldParts } = await import('../src/bold-words.js');

test('words between double stars become bold parts, the star marks go away', () => {
  assert.deepEqual(boldParts('Pick the **blue** one'), [
    { text: 'Pick the ' }, { text: 'blue', bold: true }, { text: ' one' },
  ]);
});
test('several bold words in one message', () => {
  assert.deepEqual(boldParts('**A** and **B**').filter((p) => p.bold).map((p) => p.text), ['A', 'B']);
});
test('text with no stars is one plain part', () => assert.deepEqual(boldParts('hello'), [{ text: 'hello' }]));
test('a lone or unclosed star pair stays as typed', () => {
  for (const s of ['2 ** 3', 'a **b', 'a * b * c', '****']) assert.equal(boldParts(s).map((p) => p.text).join(''), s, s);
  assert.equal(boldParts('a **b').some((p) => p.bold), false);
});
test('bold does not run across a line break', () => assert.equal(boldParts('**a\nb**').some((p) => p.bold), false));
