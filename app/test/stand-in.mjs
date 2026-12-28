// A free stand-in for the AI: the real helper runs, and CLAUDE_BIN points at a script that hands back exactly what it was sent.
// No key, no sign-in, no cost. Used by the tests.
import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync, chmodSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const get = globalThis.fetch || globalThis.__get; // ts.mjs takes fetch away

export async function standIn(more = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'tyroflow-standin-'));
  const bin = join(dir, 'claude');
  writeFileSync(bin, `#!${process.execPath}\nlet s='';process.stdin.on('data',(d)=>s+=d).on('end',()=>console.log(JSON.stringify({type:'result',result:s})));\n`);
  chmodSync(bin, 0o755);
  const port = 20000 + Math.floor(Math.random() * 20000);
  const server = spawn(process.execPath, [fileURLToPath(new URL('../helper/server.mjs', import.meta.url))], {
    env: { PATH: process.env.PATH, HOME: dir, PORT: String(port), CLAUDE_BIN: bin, LOG_FILE: join(dir, 'record.ndjson'), UPDATE_URL: 'http://127.0.0.1:9', VOICE_HOME: dir, TEMPLATE_PICKER: join(dir, 'no-picker'), ...more },
    stdio: ['ignore', 'pipe', 'ignore'],
  });
  const stop = () => { server.kill(); rmSync(dir, { recursive: true, force: true }); };
  await new Promise((ok, no) => { server.stdout.on('data', (d) => String(d).includes('Tyroflow on') && ok()); server.on('exit', () => { stop(); no(new Error('helper did not start')); }); });
  const ask = async (message, context = '') => {
    const r = await get(`http://127.0.0.1:${port}/api/chat`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ message, context }) }).then((x) => x.json());
    if (!r.ok) throw new Error(r.error);
    return r.text;
  };
  const post = (path, body) => get(`http://127.0.0.1:${port}${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).then((x) => x.json());
  return { ask, post, stop };
}
