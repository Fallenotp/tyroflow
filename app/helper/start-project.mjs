// The one place your start-a-project tool is run. It makes a real project folder and a notes folder, so the folder
// is built here from a fixed parent and a safe name, never from free text. Any trouble means "not started", never an error.
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, linkSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { PROJECT_TYPES } from '../src/project-types.js';

// The one setting that says where the tool is. It may move: set START_PROJECT, or change this line.
export const REAL_TOOL = '';
const PYTHON = process.env.START_PROJECT_PYTHON || 'python3';
const ROOT = join(homedir(), 'tyroflow-projects');
export const START_TIMEOUT = 5 * 60 * 1000;
export { PROJECT_TYPES };

// shortcut: the plan has no commands of its own yet, so each language gets its usual test command; give the plan real ones when it holds them.
const LANGUAGE = { 'phone-app': 'node', 'web-app': 'node', website: 'node', server: 'shell' };
const TEST = { node: 'npm test', shell: 'sh test.sh', python: 'python3 -m pytest -q' };

// a-z, 0-9 and single hyphens, at most 40 characters, never empty
export const projectName = (title) => (String(title ?? '').toLowerCase().match(/[a-z0-9]+/g) || []).join('-').slice(0, 40).replace(/-+$/, '') || 'project';
export const projectFolder = (title, root = process.env.PROJECTS_DIR || ROOT) => join(root, projectName(title));

const no = (why) => ({ started: false, why });
const plain = (why) => {
  const items = Array.isArray(why) ? why : [why];
  const text = items.map((x) => (typeof x === 'string' ? x : x?.problem || x?.message || JSON.stringify(x))).join('; ').replace(/\s+/g, ' ').trim().slice(0, 280);
  return text || 'The tool did not say why.';
};

function read(out, code) {
  let j; try { j = JSON.parse(out); } catch { return no('The tool gave an answer that could not be read.'); }
  if (code === 0 && j?.status === 'started' && typeof j.folder === 'string' && j.folder) return { started: true, folder: j.folder.slice(0, 300), why: '' };
  if (code === 1 && j?.status === 'stopped') return no(plain(j.why));
  return no('The tool gave an answer that could not be read.');
}

// Two plans can shorten to one folder name, so the record says which plan made it: the plan's own id when the door has one, else
// the exact title. Starting first writes that record beside the folders, made so that only one caller can make it (flag 'wx'). It is
// on disk, so it holds for a second call at the same moment, a second tab, and a helper that was restarted.
// - same plan asking again: "already started", the tool is not run. A different plan on the same name: "name is taken".
// - a start that did not happen removes its own record, so it can be asked for again.
// - a record with no project folder beside it, older than the tool's time limit, is a start that never finished (the helper died):
//   it is moved aside by one rename, which only one caller can win, and the winner writes its own record.
const recordFor = (folder, root) => join(root, '.started', basename(folder));
const FIRST = 'This plan was already started, so it is not started a second time.';
const TAKEN = 'That project name is taken by another plan. Change the title and start again.';
const ownerOf = (planId, title) => (planId ? 'id:' + planId : 'title:' + title);
const saved = (record) => { try { return readFileSync(record, 'utf8'); } catch { return ''; } };
const ownerIn = (text) => { try { return JSON.parse(text)?.owner; } catch { return undefined; } };

// null when this caller now holds the record; else the line to answer with
function claim(record, folder, body, owner, timeout) {
  for (let tries = 0; tries < 3; tries++) {
    try { writeFileSync(record, body, { flag: 'wx' }); return null; } catch (e) { if (e?.code !== 'EEXIST') return 'The project folder could not be prepared.'; }
    const seen = saved(record);
    let old; try { old = statSync(record).mtimeMs; } catch { continue; } // it just went away: try again
    if (Date.now() - old <= timeout || existsSync(folder)) return ownerIn(seen) === owner ? FIRST : TAKEN;
    const aside = `${record}.dead-${process.pid}-${randomBytes(4).toString('hex')}`;
    try { renameSync(record, aside); } catch { continue; } // another caller moved it first
    const moved = saved(aside);
    if (moved === seen) { rmSync(aside, { force: true }); continue; }
    try { linkSync(aside, record); } catch {} // what we moved was a newer record, not the dead one: put it back
    rmSync(aside, { force: true });
  }
  return ownerIn(saved(record)) === owner ? FIRST : TAKEN;
}

export function startProject({ title, projectType, short, planId }, { script = process.env.START_PROJECT || REAL_TOOL, python = PYTHON, timeout = START_TIMEOUT, root = process.env.PROJECTS_DIR || ROOT } = {}) {
  if (!PROJECT_TYPES.includes(projectType)) return Promise.resolve(no('The plan has no project type the tool knows.'));
  if (!script || !existsSync(script)) return Promise.resolve(no('The start tool is not on this computer.'));
  const folder = projectFolder(title, root);
  const record = recordFor(folder, root);
  const owner = ownerOf(planId, String(title ?? ''));
  const body = JSON.stringify({ owner, at: new Date().toISOString() }) + '\n';
  try { mkdirSync(join(root, '.started'), { recursive: true }); } catch { return Promise.resolve(no('The project folder could not be prepared.')); }
  const refused = claim(record, folder, body, owner, timeout);
  if (refused) return Promise.resolve(no(refused));
  return begin(folder, { title, projectType, short }, { script, python, timeout, root }).then((r) => { if (!r.started && saved(record) === body) rmSync(record, { force: true }); return r; });
}

function begin(folder, { title, projectType, short }, { script, python, timeout, root }) {
  const language = LANGUAGE[projectType] || 'python';
  let scratch;
  try {
    mkdirSync(root, { recursive: true });
    scratch = mkdtempSync(join(tmpdir(), 'tyroflow-start-'));
    writeFileSync(join(scratch, 'PLAN.json'), JSON.stringify({ project: projectName(title), project_type: projectType, size: short ? 'small' : 'medium', commands: { test: TEST[language] }, language }));
  } catch { return Promise.resolve(no('The project folder could not be prepared.')); }
  return new Promise((done) => {
    let out = '';
    // its own process group, so anything it starts is stopped with it
    const child = spawn(python, ['-B', script, join(scratch, 'PLAN.json'), '--folder', folder], { detached: true, stdio: ['ignore', 'pipe', 'ignore'] });
    const stop = () => { try { process.kill(-child.pid, 'SIGKILL'); } catch {} };
    const end = (r) => { clearTimeout(timer); rmSync(scratch, { recursive: true, force: true }); done(r); };
    const timer = setTimeout(() => { stop(); end(no('The tool took too long and was stopped.')); }, timeout);
    child.stdout.setEncoding('utf8').on('data', (d) => { if (out.length < 20000) out += d; });
    child.on('error', () => end(no('The start tool could not be run.')));
    child.on('close', (code) => end(read(out, code)));
  });
}
