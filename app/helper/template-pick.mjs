// The one place your template picker is read. Its answer is a hint only: anything that goes wrong is "no pick".
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';

// The one setting that says where the picker is. It may move: set TEMPLATE_PICKER, or change this line.
const SCRIPT = process.env.TEMPLATE_PICKER || '';
const PYTHON = process.env.TEMPLATE_PICKER_PYTHON || 'python3';
export const TEMPLATE_PICKER_TIMEOUT = 5000;
const NONE = { kind: null };

function read(out) {
  let j; try { j = JSON.parse(out); } catch { return NONE; }
  if (!j || !['plan', 'rules', 'small-model'].includes(j.how) || typeof j.why !== 'string') return NONE;
  if (typeof j.kind !== 'string' || !/^[\w .-]{1,60}$/.test(j.kind)) return NONE;
  return { kind: j.kind, how: j.how, why: j.why.replace(/\s+/g, ' ').slice(0, 200), untested: j.untested ?? null };
}

export function pickTemplate(job, { script = SCRIPT, python = PYTHON, timeout = TEMPLATE_PICKER_TIMEOUT } = {}) {
  if (!script || !existsSync(script)) return Promise.resolve(NONE);
  return new Promise((done) => {
    let out = '';
    // its own process group, so a model it starts is stopped with it
    const child = spawn(python, [script, '--', String(job).slice(0, 4000)], { detached: true, stdio: ['ignore', 'pipe', 'ignore'] });
    const stop = () => { try { process.kill(-child.pid, 'SIGKILL'); } catch {} };
    const timer = setTimeout(() => { stop(); done(NONE); }, timeout);
    child.stdout.setEncoding('utf8').on('data', (d) => { if (out.length < 20000) out += d; });
    child.on('error', () => { clearTimeout(timer); done(NONE); });
    child.on('close', (code) => { clearTimeout(timer); done(code === 0 ? read(out) : NONE); });
  });
}
