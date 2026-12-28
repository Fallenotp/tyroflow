// Structure check only. muse-stage.test.mjs runs the stage itself.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = (file) => readFileSync(new URL(`../src/${file}`, import.meta.url), 'utf8');

test('the stage, the muses and the waiting phrase use no unseeded randomness', () => {
  for (const file of ['stick.ts', 'muses.ts', 'side-panels.tsx']) assert.doesNotMatch(source(file), /Math\.random/, file);
});

test('the stage takes its takes from the director', () => {
  assert.match(source('stick.ts'), /import \{[^}]*\bstory\b[^}]*\bplayhead\b[^}]*\} from '\.\/muse-story'|import \{[^}]*\bplayhead\b[^}]*\bstory\b[^}]*\} from '\.\/muse-story'/);
});

test('580 is written once, in the director', () => {
  const all = ['stick.ts', 'muses.ts', 'side-panels.tsx', 'muse-story.ts'].map(source).join('\n');
  assert.equal(all.match(/\b580\b/g).length, 1);
});

test('each wait passes a seed, and tyroflow.seed overrides it', () => {
  assert.match(source('side-panels.tsx'),
    /startStick\(body\.current, Number\(lsGet\('tyroflow\.seed', ''\)\) \|\| Date\.now\(\),/);
});
