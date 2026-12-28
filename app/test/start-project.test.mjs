import './ts.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync, existsSync, readdirSync, mkdirSync, readFileSync, utimesSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const { startProject, projectFolder, projectName, START_TIMEOUT, PROJECT_TYPES, REAL_TOOL } = await import('../helper/start-project.mjs');
const { startDue, startLine } = await import('../src/idea-skills.ts');
const { startPlanning } = await import('../src/planning.ts');

const dir = mkdtempSync(join(tmpdir(), 'tyroflow-start-'));
test.after(() => rmSync(dir, { recursive: true, force: true }));
const root = join(dir, 'projects');
let n = 0;
const fake = (python) => { const f = join(dir, `start${n++}.py`); writeFileSync(f, python); return f; };
// a stand-in tool: says what it was given back as its answer, so the call itself can be checked
const says = (value, code = 0) => fake(`import sys\nprint(${JSON.stringify(typeof value === 'string' ? value : JSON.stringify(value))})\nsys.exit(${code})\n`);
const job = { title: 'My Cool Idea', projectType: 'web-app', short: false };
// each call gets its own plan title unless one is given, because a plan already started is refused
const run = (script, more = {}, title = `Idea number ${n++}`) => startProject({ ...job, title }, { script, root, ...more });

test('a started answer gives the folder, and the tool is called with the plan file and --folder DIR', async () => {
  const echo = fake('import sys,json\nplan=json.load(open(sys.argv[1]))\nassert sys.argv[2]=="--folder" and sys.argv[1].endswith(".json")\nprint(json.dumps({"status":"started","folder":sys.argv[3],"setup":plan["project_type"],"added":[],"check":"x"}))\n');
  const got = await run(echo, {}, job.title);
  assert.equal(got.started, true);
  assert.equal(got.folder, join(root, 'my-cool-idea'));
  assert.ok(existsSync(root), 'the parent is made when it is missing');
});
test('the plan file holds a lowercase-hyphen project, a valid type, a size, commands and a language, and is removed after', async () => {
  const keep = join(dir, 'seen.json');
  const copy = fake(`import sys,shutil,json\nshutil.copy(sys.argv[1], ${JSON.stringify(keep)})\nprint(json.dumps({"status":"started","folder":sys.argv[3]}))\n`);
  assert.equal((await run(copy, {}, job.title + ' two')).started, true);
  const plan = JSON.parse(spawnSync('cat', [keep], { encoding: 'utf8' }).stdout);
  assert.deepEqual(Object.keys(plan).sort(), ['commands', 'language', 'project', 'project_type', 'size']);
  assert.equal(plan.project, 'my-cool-idea-two'); assert.equal(plan.project_type, 'web-app'); assert.equal(plan.size, 'medium'); assert.equal(plan.language, 'node');
  assert.ok(Object.values(plan.commands).every((c) => typeof c === 'string' && c));
  assert.equal((await startProject({ ...job, title: 'Small server', short: true, projectType: 'server' }, { script: copy, root })).started, true);
  const small = JSON.parse(spawnSync('cat', [keep], { encoding: 'utf8' }).stdout);
  assert.equal(small.size, 'small'); assert.equal(small.language, 'shell');
});
test('a stopped answer says why, and a refusal for a folder that has things in it is shown as it came', async () => {
  const stopped = { status: 'stopped', stopped_at: 'folder', why: 'x already has things in it; a new project needs a new folder', left_behind: [] };
  const got = await run(says(stopped, 1));
  assert.equal(got.started, false);
  assert.equal(got.why, stopped.why);
  assert.equal((await run(says({ ...stopped, why: [{ message: 'no stack' }, 'second'] }, 1))).started, false);
});
test('broken output, a wrong shape, a failed run, bad arguments or no tool all mean not started, with a plain reason', async () => {
  for (const script of [says('not json'), says('[1]'), says({ status: 'started' }), says({ status: 'started', folder: 7 }), says({ status: 'maybe' }), says({ status: 'started', folder: '/x' }, 1),
    says({ status: 'stopped' }, 1), says('', 2), fake('raise SystemExit(2)\n'), join(dir, 'missing.py'), '']) {
    const got = await run(script);
    assert.equal(got.started, false, script);
    assert.match(got.why, /^\S.{5,300}$/s, script);
  }
  assert.equal((await run(says({ status: 'started', folder: '/x' }), { python: join(dir, 'no-python') })).started, false);
});
test('a tool that hangs, even through a child of its own, is stopped at the time limit', async () => {
  assert.equal(START_TIMEOUT, 5 * 60 * 1000);
  const slow = fake('import subprocess,sys\nsubprocess.run([sys.executable,"-c","import time; time.sleep(30)"])\n');
  const t0 = Date.now();
  const got = await run(slow, { timeout: 500 });
  assert.equal(got.started, false); assert.match(got.why, /too long/);
  assert.ok(Date.now() - t0 < 5000);
});
test('the folder is always <parent>/<name>, whatever the plan title says', () => {
  const nasty = ['../../etc/passwd', '/etc/passwd', 'a/b/c', '..', '.', ' ', '', '-rf', '--help', '--folder x', 'My  Idea ok', 'ÄÖ ünï', 'x'.repeat(200), '\n\0', 'a b\\c', '-', '---a---', 'Idea: the "best" one!'];
  for (const t of nasty) {
    const name = projectName(t), f = projectFolder(t, root);
    assert.match(name, /^[a-z0-9]+(-[a-z0-9]+)*$/, JSON.stringify(t));
    assert.ok(name.length >= 1 && name.length <= 40, JSON.stringify(t));
    assert.equal(f, join(root, name));
    assert.equal(dirname(f), resolve(root), JSON.stringify(t));
    assert.equal(resolve(f), f);
  }
  assert.equal(projectName('My Cool Idea'), 'my-cool-idea');
  assert.equal(projectName('-rf'), 'rf');
  assert.equal(projectName('x'.repeat(200)).length, 40);
  assert.equal(projectName('a'.repeat(39) + ' b'), 'a'.repeat(39)); // cut at 40 never ends on a hyphen
});
test('a project type that is not on the list is never sent to the tool', async () => {
  const never = fake('open(' + JSON.stringify(join(dir, 'ran')) + ',"w")\n');
  for (const projectType of ['', 'cli', 'web-app; rm', undefined, 'Web-App']) assert.equal((await startProject({ ...job, projectType }, { script: never, root })).started, false);
  assert.equal(existsSync(join(dir, 'ran')), false);
  assert.equal(PROJECT_TYPES.length, 15);
});

test('a plan that was started is refused a second time, even at the same moment, and the tool is run once', async () => {
  const count = join(dir, 'count.txt');
  const once = fake(`import sys,json,time\nopen(${JSON.stringify(count)},"a").write("x")\ntime.sleep(0.3)\nprint(json.dumps({"status":"started","folder":sys.argv[3]}))\n`);
  const [a, b] = await Promise.all([run(once, {}, 'Same Plan'), run(once, {}, 'Same Plan')]);
  assert.deepEqual([a.started, b.started].sort(), [false, true]);
  const refused = a.started ? b : a;
  assert.match(refused.why, /already started/);
  const again = await run(once, {}, 'Same Plan');
  assert.equal(again.started, false); assert.match(again.why, /already started/);
  assert.equal(spawnSync('cat', [count], { encoding: 'utf8' }).stdout, 'x');
  assert.equal((await run(once, {}, 'Another Plan')).started, true); // a different plan is not held back
});
test('a plan started before a helper restart is not started again (the record is on disk, not in memory)', async () => {
  const count = join(dir, 'count-restart.txt');
  const once = fake(`import sys,json\nopen(${JSON.stringify(count)},"a").write("x")\nprint(json.dumps({"status":"started","folder":sys.argv[3]}))\n`);
  assert.equal((await run(once, {}, 'Survives Restart')).started, true);
  const restarted = await import('../helper/start-project.mjs?restarted'); // a second copy of the module = a helper that just started
  const again = await restarted.startProject({ ...job, title: 'Survives Restart' }, { script: once, root });
  assert.equal(again.started, false); assert.match(again.why, /already started/);
  assert.equal(spawnSync('cat', [count], { encoding: 'utf8' }).stdout, 'x');
});
// A counting stand-in: one "x" per run, so how often the tool ran can be read back.
const counter = (name) => {
  const file = join(dir, `${name}.txt`);
  return { file, runs: () => (existsSync(file) ? readFileSync(file, 'utf8').length : 0),
    tool: fake(`import sys,json\nopen(${JSON.stringify(file)},"a").write("x")\nprint(json.dumps({"status":"started","folder":sys.argv[3]}))\n`) };
};
// what a helper that died after writing its record leaves behind: the record, no project folder, and an old time
const leftBehind = (title, ageMs, owner = 'title:' + title) => {
  const rec = join(root, '.started', projectName(title));
  mkdirSync(dirname(rec), { recursive: true });
  writeFileSync(rec, JSON.stringify({ owner, at: new Date(Date.now() - ageMs).toISOString() }) + '\n');
  const old = new Date(Date.now() - ageMs); utimesSync(rec, old, old);
  return rec;
};

test('two different plans whose titles shorten to the same folder name: the second is told the name is taken, not "already started", and the tool is not run for it', async () => {
  const cases = [['My App!', 'MY APP'], ['', '???'], ['x'.repeat(60) + ' one', 'x'.repeat(60) + ' two']];
  for (const [first, second] of cases) {
    assert.equal(projectName(first), projectName(second), `${first} / ${second}`);
    const c = counter(`clash-${n++}`);
    assert.equal((await run(c.tool, {}, first)).started, true);
    const got = await run(c.tool, {}, second);
    assert.equal(got.started, false);
    assert.match(got.why, /name is taken/i); assert.match(got.why, /change the title/i);
    assert.doesNotMatch(got.why, /already started/i);
    assert.equal(c.runs(), 1, 'the tool ran once, for the first plan only');
    const same = await run(c.tool, {}, first); // the plan that made the record still gets the already-started line
    assert.equal(same.started, false); assert.match(same.why, /already started/);
    assert.equal(c.runs(), 1);
  }
});
test('when the door gives a plan id, the id is the plan: same id is "already started" even with a new title, another id on the same name is "taken"', async () => {
  const c = counter('by-id');
  const ask = (planId, title) => startProject({ ...job, title, planId }, { script: c.tool, root });
  assert.equal((await ask('plan-1', 'Id Plan')).started, true);
  assert.match((await ask('plan-1', 'ID  PLAN!')).why, /already started/);
  const other = await ask('plan-2', 'Id Plan');
  assert.match(other.why, /name is taken/i); assert.doesNotMatch(other.why, /already started/i);
  assert.equal(c.runs(), 1);
});
test('a record with no project folder, older than the time limit, is a start that never finished: the next call takes it over, only one of two at the same moment', async () => {
  const c = counter('stale');
  leftBehind('Died Midway', 10 * 60 * 1000);
  const [a, b] = await Promise.all([run(c.tool, {}, 'Died Midway'), run(c.tool, {}, 'Died Midway')]);
  assert.deepEqual([a.started, b.started].sort(), [false, true]);
  assert.match((a.started ? b : a).why, /already started/);
  assert.equal(c.runs(), 1);
  // a different plan may take a dead record over too, and a record left by a dead start of a different plan is not "already started" for it
  const d = counter('stale-other');
  leftBehind('Died Again', 10 * 60 * 1000, 'title:Someone Else');
  assert.equal((await run(d.tool, {}, 'Died Again')).started, true);
  assert.equal(d.runs(), 1);
});
test('a record that is not yet older than the time limit, or that has its project folder beside it, is not taken over', async () => {
  const c = counter('not-stale');
  leftBehind('Still Going', 60 * 1000);
  const fresh = await run(c.tool, {}, 'Still Going');
  assert.equal(fresh.started, false); assert.match(fresh.why, /already started/);
  leftBehind('Has Folder', 10 * 60 * 1000);
  mkdirSync(join(root, 'has-folder'), { recursive: true });
  assert.equal((await run(c.tool, {}, 'Has Folder')).started, false);
  assert.equal(c.runs(), 0);
  leftBehind('Short Limit', 2000);
  assert.equal((await run(c.tool, { timeout: 1000 }, 'Short Limit')).started, true); // "older than the tool's own limit" uses the limit given
});

test('a start that did not happen can be asked for again', async () => {
  assert.equal((await run(says({ status: 'stopped', why: 'not now' }, 1), {}, 'Retry Me')).started, false);
  assert.equal((await run(says({ status: 'started', folder: '/x' }), {}, 'Retry Me')).started, true);
});

const at = (step, more = {}) => ({ ...startPlanning(), step, ...more });
const papers = { project_type: 'web-app' };
test('it ships on, is asked for once per plan, only at "Ready to run" and only with a valid project type', () => {
  assert.equal(startDue(at(19), {}, papers), true);
  assert.equal(startDue(at(18), {}, papers), false);
  assert.equal(startDue(at(19, { started: { ok: false, line: 'x' } }), {}, papers), false);
  for (const bad of [{}, { project_type: 'cli' }, { project_type: ' web-app\n' }]) assert.equal(startDue(at(19), {}, bad), false, JSON.stringify(bad));
});
test('with no_start_project set nothing is started, and the other switches do not turn it off', () => {
  assert.equal(startDue(at(19), { no_start_project: true }, papers), false);
  assert.equal(startDue(at(19), { no_reframe: true, no_sharpen: true }, papers), true);
  assert.equal(startDue(at(19), { no_path: true }, papers), false);
});
test('the person gets one plain line, started with the folder or not started with the reason', () => {
  assert.equal(startLine({ started: true, folder: '/p/x', why: '' }), 'Your project folder is ready: /p/x');
  assert.equal(startLine({ started: false, why: 'it is full' }), 'The project folder was not started: it is full. Your plan is still accepted.');
});

test('the app reaches the tool named in the setting through the helper, and a bad type is turned away', async () => {
  const { standIn } = await import('./stand-in.mjs');
  const parent = join(dir, 'served');
  const ai = await standIn({ START_PROJECT: says({ status: 'started', folder: '/ignored' }), START_PROJECT_PYTHON: 'python3', PROJECTS_DIR: parent });
  try {
    const ok = await ai.post('/api/start-project', { title: 'Box ../x', project_type: 'web-app', short: true });
    assert.deepEqual([ok.ok, ok.started, ok.folder], [true, true, '/ignored']);
    const bad = await ai.post('/api/start-project', { title: 'Box', project_type: 'nope' });
    assert.deepEqual([bad.ok, bad.started], [true, false]);
    assert.equal((await ai.post('/api/start-project', { title: 7 })).started, false);
  } finally { ai.stop(); }
});

