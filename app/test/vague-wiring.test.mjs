// Structure check only, like muse-wiring.test.mjs: the page file is not run here (it needs react), so this finds the pieces in the source.
// The behaviour behind them is in vague.test.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import './ts.mjs';

const source = (file) => readFileSync(new URL(`../src/${file}`, import.meta.url), 'utf8');
const page = source('side-panels.tsx');

test('the page file takes the vagueness paper in, keeps it with the plan, and takes it out of the chat text', () => {
  assert.match(page, /import \{[^}]*\btakeVague\b[^}]*\} from '\.\/vague'/);
  const paperList = page.match(/replace\(\/\^PAPER \(([^)]*)\):/);
  assert.ok(paperList, 'the PAPER pattern');
  assert.ok(paperList[1].split('|').includes('vagueness'), 'vagueness is one of the paper names');
  assert.match(page, /name === 'vagueness'/);
  assert.match(page, /takeVague\(body, [^)]*\)/);
  assert.match(page, /Object\.entries\(got\.sets\)\.forEach\(([^)]*)\) => log\('paper\.set'/);
});

test('the button "Go on without more questions" is on the page, shows only while parts remain, and records the release', () => {
  assert.match(page, /data-testid="vague-go-on"/);
  assert.match(page, /Go on without more questions/);
  assert.match(page, /vagueWalking\(/);
  assert.match(page, /log\('paper\.set', \{ plan: topOf\(rec\), name: 'vague_released', text: '1' \}\)/);
});

test('the settings page has the switch, on to start, and it writes no_vague', () => {
  assert.match(page, /testid="set-vague" on=\{!rec\.switches\.no_vague\} set=\{\(v\) => log\('planning\.switch', \{ id: 'no_vague', on: !v \}\)\}/);
});

test('the skill functions call the walk; they hold no word list or pattern for what is vague', () => {
  assert.match(source('idea-skills.ts'), /import \{[^}]*\bvagueGuide\b[^}]*\bvagueHolds\b[^}]*\} from '\.\/vague'|import \{[^}]*\bvagueHolds\b[^}]*\bvagueGuide\b[^}]*\} from '\.\/vague'/);
  for (const file of ['vague.ts', 'idea-skills.ts']) {
    for (const w of ['maybe', 'whatever', 'stuff', 'somehow', 'sort of', 'kind of', 'etc']) assert.doesNotMatch(source(file), new RegExp(`['"\`]${w}['"\`]`, 'i'), `${file}: ${w}`);
    assert.doesNotMatch(source(file), /\.test\((request|req|message|said)\b/, file);
  }
  assert.doesNotMatch(page, /vague[A-Za-z]*(Words|Pattern|Regex)\b/);
});

test('the two skill texts and the planning step texts are not edited by this job', () => {
  assert.match(source('skills/reframe.ts'), /Do not edit/);
  assert.match(source('skills/sharpen.ts'), /Do not edit/);
  assert.doesNotMatch(source('planning.ts'), /vagueness/);
});

test('no scene or muse file mentions the vague code, and the vague code imports no scene or muse file', () => {
  const scenes = readdirSync(new URL('../src/', import.meta.url)).filter((f) => /^(muse|stick|word-acts|stick-acts)/.test(f));
  assert.ok(scenes.length >= 4, scenes.join());
  for (const f of scenes) assert.doesNotMatch(source(f), /vague/i, f);
  assert.doesNotMatch(source('vague.ts'), /from '\.\/(muse|stick|word-acts)/);
  assert.match(source('muse-story.ts'), /EXIT_MS = 580/);
});

test('step 1 and the walk are asked for through the one place the other skills are asked for', () => {
  assert.match(page, /skillGuide\(planningOf\(currentState\(\)\)/);
  assert.match(page, /skillHolds\(planningOf\(st\)/);
});

// ---- settings and the whole app ----

const toggle = (testid) => {
  const m = page.match(new RegExp(`<Toggle testid="${testid}" on=\\{!rec\\.switches\\.(\\w+)\\} set=\\{\\(v\\) => log\\('planning\\.switch', \\{ id: '(\\w+)', on: !v \\}\\)\\} name="([^"]*)" note="([^"]*)"`));
  assert.ok(m, `the ${testid} toggle`);
  return { reads: m[1], writes: m[2], name: m[3], note: m[4] };
};
const words = (s) => s.split(/\s+/).filter(Boolean).length;

test('both switches are in settings, on to start, each used once, and each writes its own id', () => {
  const walk = toggle('set-vague'), check = toggle('set-vague-check');
  assert.deepEqual([walk.reads, walk.writes], ['no_vague', 'no_vague']);
  assert.deepEqual([check.reads, check.writes], ['no_vague_check', 'no_vague_check']);
  for (const id of ['set-vague', 'set-vague-check']) assert.equal(page.split(`testid="${id}"`).length - 1, 1, id);
  for (const id of ['no_vague', 'no_vague_check']) assert.equal(page.split(`id: '${id}'`).length - 1, 1, id);
});

test('the switch words are short and plain: a short name, short lines, no jargon', () => {
  for (const id of ['set-vague', 'set-vague-check']) {
    const t = toggle(id);
    assert.ok(words(t.name) <= 6, `${id} name: ${t.name}`);
    const lines = t.note.split(/(?<=[.?!])\s+/);
    assert.ok(lines.length <= 3, `${id} note has ${lines.length} lines`);
    for (const line of lines) assert.ok(words(line) <= 10, `${id} line too long: ${line}`);
    assert.ok(words(t.note) <= 22, `${id} note: ${t.note}`);
    assert.match(t.note, /\bOff:/, `${id} says what Off does`);
    assert.doesNotMatch(`${t.name} ${t.note}`, /\b(parser|paper|verdict|kind|anchor|quote|vagueness|fresh agent)\b/i, id);
  }
});

test('the exit time is written once, and no scene or muse file imports the vague code (nor the other way round)', () => {
  const files = readdirSync(new URL('../src/', import.meta.url)).filter((f) => /\.(ts|tsx|js)$/.test(f));
  const writes = files.filter((f) => /\bEXIT_MS\s*=\s*\d/.test(source(f)));
  assert.deepEqual(writes, ['muse-story.ts']);
  assert.equal((source('muse-story.ts').match(/\bEXIT_MS\s*=\s*\d/g) || []).length, 1);
  const scenes = files.filter((f) => /^(muse|stick|word-acts|stick-acts)/.test(f));
  for (const f of scenes) assert.doesNotMatch(source(f), /from '\.\/(vague|idea-skills)|vague/i, f);
  for (const f of ['vague.ts', 'idea-skills.ts']) assert.doesNotMatch(source(f), /from '\.\/(muse|stick|word-acts)/, f);
});

test('six made-up requests: three clear, three vague, each run through the parser with a hand-written paper', async () => {
  const { takeVagueness } = await import('../src/vague.ts');
  const set = JSON.parse(readFileSync(new URL('./fixtures/vague-requests.json', import.meta.url), 'utf8'));
  assert.equal(set.length, 6);
  assert.equal(set.filter((r) => r.kind === 'clear').length, 3);
  assert.equal(set.filter((r) => r.kind === 'vague').length, 3);
  for (const r of set) {
    const got = takeVagueness(r.paper, r.request);
    assert.equal(got.ok, true, `${r.id}: ${got.reason}`);
    assert.equal(got.verdict, r.kind, r.id);
    assert.deepEqual(got.parts.map((p) => p.quote), r.quotes, r.id);
    for (const q of r.quotes) assert.ok(r.request.toLowerCase().includes(q.toLowerCase()), `${r.id}: ${q} is in the request`);
    if (r.kind === 'vague') {
      assert.ok(got.parts.length >= 1 && got.parts.length <= 4, r.id);
      assert.equal(got.next, got.parts[0].question, r.id);
      // the same paper read against a different request has quotes it cannot find, so it is refused
      const other = set.find((o) => o.id !== r.id && o.kind === 'vague').request;
      assert.equal(takeVagueness(r.paper, other).ok, false, `${r.id} against another request`);
    }
  }
});

