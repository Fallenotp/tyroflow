import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

// the root is only used to find the gate; each case builds its own small folder, so the time does not depend on how big the project is
const script = join(fileURLToPath(new URL('../../', import.meta.url)), 'scripts', 'may-go-live.sh');
const gate = (dir) => { const env = { ...process.env }; delete env.NODE_TEST_CONTEXT; return spawnSync('sh', [script, dir], { encoding: 'utf8', env }); };

// the stand-in build parses the screen file, so a screen that does not parse fails the build and not a test
const BUILD = `node --check src/screen.js && node -e "require('fs').mkdirSync('dist/built',{recursive:true});require('fs').writeFileSync('dist/index.html','new')"`;
const PASSING = "import test from 'node:test';\ntest('ok', () => {});\n";
const FAILING = "import test from 'node:test';\nimport assert from 'node:assert';\ntest('planted', () => assert.fail('planted'));\n";

const fixture = (screen = 'module.exports = 1;\n') => {
  const dir = mkdtempSync(join(tmpdir(), 'tyroflow-gate-'));
  for (const d of ['test', 'helper', 'src']) mkdirSync(join(dir, 'app', d), { recursive: true });
  writeFileSync(join(dir, 'app', 'package.json'), JSON.stringify({ scripts: { build: BUILD } }));
  writeFileSync(join(dir, 'app', 'test', 'ok.test.mjs'), PASSING);
  writeFileSync(join(dir, 'app', 'helper', 'help.mjs'), 'export const help = 1;\n');
  writeFileSync(join(dir, 'app', 'src', 'screen.js'), screen);
  return dir;
};
const noBuildInGivenFolder = (dir) => assert.equal(existsSync(join(dir, 'app', 'dist', 'built')), false, 'the build must write to the gate\'s own copy, not the folder it was given');

test('a planted fault is held back by name, and without it the folder may go live', { timeout: 60000 }, () => {
  const dir = fixture();
  try {
    const fault = join(dir, 'app', 'test', 'planted.test.mjs');
    writeFileSync(fault, FAILING);
    const held = gate(dir);
    assert.equal(held.status, 1, held.stderr);
    assert.equal(held.stdout, 'HELD BACK: app/test/planted.test.mjs\n');
    rmSync(fault);
    const ok = gate(dir);
    assert.equal(ok.status, 0, ok.stdout + ok.stderr);
    assert.equal(ok.stdout, 'MAY GO LIVE\n');
    noBuildInGivenFolder(dir);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
test('a screen file that does not parse fails the build and is held back by name', { timeout: 60000 }, () => {
  const dir = fixture('const = ;\n');
  try {
    const held = gate(dir);
    assert.equal(held.status, 1, held.stdout + held.stderr);
    assert.equal(held.stdout, 'HELD BACK: app build\n');
    writeFileSync(join(dir, 'app', 'src', 'screen.js'), 'module.exports = 1;\n');
    const ok = gate(dir);
    assert.equal(ok.status, 0, ok.stdout + ok.stderr);
    assert.equal(ok.stdout, 'MAY GO LIVE\n');
    noBuildInGivenFolder(dir);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
test('a folder with no tests is held back', { timeout: 60000 }, () => {
  const empty = mkdtempSync(join(tmpdir(), 'tyroflow-gate-'));
  try { const r = gate(empty); assert.equal(r.status, 1); assert.match(r.stdout, /^HELD BACK: /); } finally { rmSync(empty, { recursive: true, force: true }); }
});

// a browser test that cannot start must hold the gate by name, whatever the reason; "not run" may never be followed by MAY GO LIVE
const cannotStart = {
  'no playwright': "raise ModuleNotFoundError(\"No module named 'playwright'\")\n",
  'no browser': "raise SystemExit(\"playwright._impl._errors.Error: BrowserType.launch: Executable doesn't exist at /nowhere\")\n",
  'a crash before its first line': "raise RuntimeError('boom')\n",
};
for (const [why, body] of Object.entries(cannotStart)) {
  test(`a browser test that cannot start (${why}) is held back by name, never MAY GO LIVE`, { timeout: 60000 }, () => {
    const dir = fixture();
    try {
      writeFileSync(join(dir, 'test_cannot.py'), body);
      const held = gate(dir);
      assert.equal(held.status, 1, held.stdout + held.stderr);
      assert.equal(held.stdout, 'HELD BACK: test_cannot.py\n');
      assert.doesNotMatch(held.stdout + held.stderr, /MAY GO LIVE/);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
}
test('a browser test that starts and passes still lets the folder go live', { timeout: 60000 }, () => {
  const dir = fixture();
  try {
    writeFileSync(join(dir, 'test_starts.py'), "print('PASS one')\nprint('1 passed')\n");
    const ok = gate(dir);
    assert.equal(ok.status, 0, ok.stdout + ok.stderr);
    assert.equal(ok.stdout, 'MAY GO LIVE\n');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

// Browser tests must only ever see the build this run has just made.
test('an old saved page is never served: the browser tests are given the build made in this run', { timeout: 60000 }, () => {
  const dir = fixture();
  try {
    mkdirSync(join(dir, 'app', 'dist'), { recursive: true });
    writeFileSync(join(dir, 'app', 'dist', 'old.html'), 'an old page');
    writeFileSync(join(dir, 'test_served.py'), `import os
d = os.environ.get('TYROFLOW_FRESH_DIST', '')
good = os.path.isdir(os.path.join(d, 'built')) and not os.path.exists(os.path.join(d, 'old.html')) and not os.path.exists('app/dist/old.html')
print('PASS fresh' if good else 'FAIL old page')
print('1/1 passed' if good else '0/1 passed')
`);
    const ok = gate(dir);
    assert.equal(ok.stdout, 'MAY GO LIVE\n', ok.stderr);
    assert.equal(ok.status, 0);
    assert.equal(existsSync(join(dir, 'app', 'dist', 'old.html')), true, 'the folder it was given must not be changed');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
test('a build that fails stops the run before any browser test starts', { timeout: 60000 }, () => {
  const dir = fixture('const = ;\n');
  try {
    const mark = join(dir, 'browser-test-ran');
    writeFileSync(join(dir, 'test_marks.py'), `open(${JSON.stringify(mark)}, 'w').close()\nprint('1/1 passed')\n`);
    const held = gate(dir);
    assert.equal(held.status, 1);
    assert.equal(held.stdout, 'HELD BACK: app build\n');
    assert.equal(existsSync(mark), false, 'no browser test may start after a failed build');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
for (const [what, build] of [['no folder', 'node -e 0'], ['an empty folder', 'mkdir dist']]) test(`a build that says it worked but leaves ${what} is held back`, { timeout: 60000 }, () => {
  const dir = fixture();
  try {
    writeFileSync(join(dir, 'app', 'package.json'), JSON.stringify({ scripts: { build } }));
    const held = gate(dir);
    assert.equal(held.status, 1);
    assert.equal(held.stdout, 'HELD BACK: app build\n');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
