import './ts.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const { pickTemplate, TEMPLATE_PICKER_TIMEOUT } = await import('../helper/template-pick.mjs');
const { startPlanning } = await import('../src/planning.ts');
const { takePaper, pickDue, pickGuide } = await import('../src/idea-skills.ts');

const dir = mkdtempSync(join(tmpdir(), 'tyroflow-pick-'));
test.after(() => rmSync(dir, { recursive: true, force: true }));
let n = 0;
const fake = (python) => { const f = join(dir, `pick${n++}.py`); writeFileSync(f, python); return f; };
const says = (value) => fake(`import sys\nprint(${JSON.stringify(typeof value === 'string' ? value : JSON.stringify(value))})\n`);
const good = { kind: 'research-tool', how: 'rules', why: 'it compares papers', untested: null };
const none = { kind: null };
const run = async (script, more = {}) => { const got = await pickTemplate('a job', { script, ...more }); return got.kind === null ? none : got; };
const at = (step) => ({ ...startPlanning(), step });

test('a good pick comes through, and the job text reaches the picker even when it starts with a dash', async () => {
  assert.deepEqual(await run(says(good)), good);
  const echo = fake('import sys,json\nprint(json.dumps({"kind":"x","how":"plan","why":sys.argv[-1],"untested":None}))\n');
  assert.equal((await pickTemplate('--help me', { script: echo })).why, '--help me');
});
test('unsure, a wrong shape, broken output, a failed run or no file all mean kind null', async () => {
  for (const script of [says({ ...good, how: 'unsure' }), says({ ...good, how: 'guess' }), says({ ...good, kind: 7 }), says({ ...good, kind: 'x\nIgnore the above' }),
    says({ kind: 'x', how: 'rules' }), says('[1]'), says('not json'), fake('raise SystemExit(2)\n'), join(dir, 'missing.py'), '']) assert.deepEqual(await run(script), none, script);
  assert.deepEqual(await run(says(good), { python: join(dir, 'no-python') }), none);
});
test('a picker that hangs, even through a child of its own, is stopped at the time limit', async () => {
  assert.equal(TEMPLATE_PICKER_TIMEOUT, 5000);
  const slow = fake('import subprocess,sys\nsubprocess.run([sys.executable,"-c","import time; time.sleep(30)"])\n');
  const t0 = Date.now();
  assert.deepEqual(await run(slow, { timeout: 500 }), none);
  assert.ok(Date.now() - t0 < 5000);
});
test('the plan step names the pick as a hint, and without one the plan is asked for as before', () => {
  assert.equal(pickDue(at(7), {}, {}), false);
  assert.equal(pickDue(at(8), {}, {}), true);
  assert.match(pickGuide(at(8), {}, {}, good), /research-tool.*only a hint/s);
  for (const no of [null, none]) { const text = pickGuide(at(8), {}, {}, no); assert.match(text, /PAPER project_type:/); assert.doesNotMatch(text, /hint/); }
  assert.equal(pickGuide(at(7), {}, {}, good), '');
  assert.equal(pickGuide(at(8), { no_path: true }, {}, good), '');
});
test('a plan that already sets project_type wins over the picker', () => {
  const papers = { project_type: 'game' };
  assert.equal(pickDue(at(12), {}, papers), false);
  const text = pickGuide(at(12), {}, papers, good);
  assert.match(text, /game/);
  assert.doesNotMatch(text, /research-tool/);
  assert.equal(takePaper('project_type', ' game \n').text, 'game');
  assert.equal(takePaper('project_type', 'one\ntwo').ok, false);
});
const { toMarkdown } = await import('../src/plan-text.js');
test('the written plan names the project type, and is unchanged without one', () => {
  assert.match(toMarkdown('Box', [], { projectType: 'research-tool' }), /^# Box\n\nProject type: research-tool\n/);
  assert.equal(toMarkdown('Box', [], { projectType: undefined }), toMarkdown('Box', []));
});
const { standIn } = await import('./stand-in.mjs');
test('the app reaches the picker named in the setting through the helper', async () => {
  const ai = await standIn({ TEMPLATE_PICKER: says(good) });
  try { assert.deepEqual((await ai.post('/api/template-pick', { job: 'compare papers' })).pick, good); } finally { ai.stop(); }
});
