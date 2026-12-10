// The small helper that runs on the Mac. No packages needed: plain Node.
// 1) serves the app, 2) passes chat messages to the person's own Claude Code (their subscription),
// the same way T3 Code and Orca do it: by driving the agent program already signed in on this computer.
import http from 'node:http';
import { spawn } from 'node:child_process';
import { readFile, appendFile, mkdir, writeFile, rename, readdir , stat, mkdtemp, rm } from 'node:fs/promises';
import { homedir, tmpdir } from 'node:os';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { extname, join, normalize, dirname, basename, sep, resolve as full } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(fileURLToPath(new URL('.', import.meta.url)), '..', 'dist');
const PORT = Number(process.env.PORT || 4317);
const HOST = process.env.HOST || '127.0.0.1';
// the record: one file, one line per action, shared by every device that opens the app
const LOG = process.env.LOG_FILE || join(ROOT, '..', 'data', 'record.ndjson');
const readLog = async () => { try { return (await readFile(LOG, 'utf8')).split('\n').filter(Boolean); } catch { return []; } };
const CLAUDE = process.env.CLAUDE_BIN || 'claude';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2' };

import { RULES } from '../src/rules.js';
import { SOUL, expertTask, readExpert } from '../src/expert.js';
import * as memory from './memory.mjs';
import { checkChart } from './chart-check.mjs';
import { REVIEW_SOUL, REVIEWS, reviewTask, readReview } from '../src/reviewer.js';
import { LEAD_SOUL } from '../src/soul.js';
import * as fx from '../src/field-expert.js';
import { lookup } from 'node:dns/promises';

// A passcode protects the app from other devices. This computer itself never needs it.
// It is made on first run and kept beside the record; nothing about the owner is written into the code.
const CODE_FILE = join(LOG, '..', 'passcode.txt');
let CODE = '';
// New passcodes are 12 letters and numbers in three groups (no look-alikes such as 0/o or 1/l), easy to type on a phone.
const ABC = 'abcdefghjkmnpqrstuvwxyz23456789';
const newCode = () => Array.from(randomBytes(12), (b) => ABC[b % ABC.length]).join('').replace(/(.{4})(.{4})(.{4})/, '$1-$2-$3');
const plain = (c) => String(c || '').toLowerCase().replace(/[^a-z0-9]/g, '');
const saveCode = async () => { try { await mkdir(join(LOG, '..'), { recursive: true }); await writeFile(CODE_FILE, CODE + '\n'); } catch {} };
const loadCode = async () => {
  try { CODE = (await readFile(CODE_FILE, 'utf8')).trim(); } catch {}
  if (!CODE) { CODE = newCode(); await saveCode(); }
};
await loadCode();
// A request passed on by a secure front door on this computer (for example Tailscale's own HTTPS) comes from another device, so it needs the passcode too.
const isLocal = (req) => !process.env.TREAT_ALL_AS_REMOTE && !req.headers['x-forwarded-for'] && !req.headers['tailscale-user-login'] && ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress || '');
// Guessing is slowed down: after 8 wrong passcodes from one device, that device waits 5 minutes.
const wrong = new Map();
// who is asking: the address added by the front door on this computer (the last one in the list), never one the sender typed themselves
const who = (req) => String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',').pop().trim();
const same = (a, b) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && timingSafeEqual(x, y); };
const blocked = (req) => { const w = wrong.get(who(req)); return !!w && w.n >= 8 && Date.now() - w.at < 5 * 60000; };
const allowed = (req) => {
  if (isLocal(req)) return true;
  if (blocked(req)) return false;
  const given = plain(req.headers['x-tyroflow-code']);
  if (CODE && given && same(given, plain(CODE))) { wrong.delete(who(req)); return true; }
  if (given) { const w = wrong.get(who(req)); wrong.set(who(req), w && Date.now() - w.at < 5 * 60000 ? { n: w.n + 1, at: Date.now() } : { n: 1, at: Date.now() }); }
  return false;
};

// Which version this is, and whether a newer one is out. The check is one small public file; nothing about the person is sent.
const VERSION_FILE = join(ROOT, '..', 'version.json');
let ABOUT = { version: '0.0.0', repo: '' };
try { ABOUT = { ...ABOUT, ...JSON.parse(await readFile(VERSION_FILE, 'utf8')) }; } catch {}
const UPDATE_URL = process.env.UPDATE_URL || (ABOUT.repo ? `https://raw.githubusercontent.com/${ABOUT.repo}/main/app/version.json` : '');
let LATEST = '';
const newer = (a, b) => { const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number); for (let i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); } return false; };
const checkUpdate = async () => { if (!UPDATE_URL) return; try { const j = await (await fetch(UPDATE_URL, { signal: AbortSignal.timeout(8000) })).json(); if (j && typeof j.version === 'string' && /^\d+(\.\d+){0,2}$/.test(j.version)) LATEST = j.version; } catch {} };
checkUpdate(); setInterval(checkUpdate, 24 * 3600 * 1000).unref();

// Looking at folders on this computer, to start a plan from one. Names only, plus the folder's own read-me.
const SKIP = new Set(['node_modules', 'dist', 'build', 'target', '__pycache__', 'venv', 'Library']);
async function listFolders(at) {
  const here = full(at || homedir());
  const names = (await readdir(here, { withFileTypes: true })).filter((d) => d.isDirectory() && !d.name.startsWith('.')).map((d) => d.name).sort((a, b) => a.localeCompare(b));
  return { ok: true, at: here, name: basename(here) || here, parent: dirname(here) !== here ? dirname(here) : '', folders: names.slice(0, 400) };
}
async function readFolder(at) {
  const root = full(at); const files = []; let readme = '';
  const walk = async (dir, depth) => {
    let list = []; try { list = await readdir(dir, { withFileTypes: true }); } catch { return; }
    for (const d of list.sort((a, b) => a.name.localeCompare(b.name))) {
      if (files.length >= 300 || d.name.startsWith('.') || SKIP.has(d.name)) continue;
      const rel = join(dir, d.name).slice(root.length + 1);
      if (d.isDirectory()) { files.push(rel + '/'); if (depth < 2) await walk(join(dir, d.name), depth + 1); }
      else { files.push(rel); if (!readme && depth === 0 && /^readme(\.|$)/i.test(d.name)) { try { readme = (await readFile(join(dir, d.name), 'utf8')).slice(0, 6000); } catch {} } }
    }
  };
  await walk(root, 0);
  return { ok: true, name: basename(root), files, readme };
}

// Any model that speaks the common chat format: a local one (Ollama, LM Studio...) or an online one.
// Turning a PDF into Markdown with a service the person chose and gave a key for. The PDF goes to that service and nowhere else.
const DATALAB = (process.env.DATALAB_URL || 'https://www.datalab.to').replace(/\/+$/, '');
const MISTRAL = (process.env.MISTRAL_URL || 'https://api.mistral.ai').replace(/\/+$/, '');
async function pdfToMarkdown({ name, data, via, key }) {
  if (!key || typeof key !== 'string') return { ok: false, error: 'no key' };
  if (!data || typeof data !== 'string') return { ok: false, error: 'no file' };
  const bytes = Buffer.from(data, 'base64');
  if (bytes.subarray(0, 5).toString('latin1') !== '%PDF-') return { ok: false, error: 'not a PDF' };
  try {
    if (via === 'mistral') {
      const res = await fetch(MISTRAL + '/v1/ocr', { method: 'POST', signal: AbortSignal.timeout(120000), headers: { 'content-type': 'application/json', authorization: 'Bearer ' + key },
        body: JSON.stringify({ model: 'mistral-ocr-latest', document: { type: 'document_url', document_url: 'data:application/pdf;base64,' + data }, include_image_base64: false }) });
      if (!res.ok) return { ok: false, error: res.status === 401 ? 'the key was refused' : 'error ' + res.status };
      const j = await res.json(); const md = (j.pages || []).map((p) => p.markdown || '').join('\n\n').trim();
      return md ? { ok: true, markdown: md, pages: (j.pages || []).length } : { ok: false, error: 'nothing came back' };
    }
    const form = new FormData(); form.append('file', new Blob([bytes], { type: 'application/pdf' }), String(name || 'file.pdf').slice(0, 120)); form.append('output_format', 'markdown'); form.append('mode', 'accurate');
    const first = await fetch(DATALAB + '/api/v1/convert', { method: 'POST', signal: AbortSignal.timeout(60000), headers: { 'X-API-Key': key }, body: form });
    if (!first.ok) return { ok: false, error: first.status === 401 || first.status === 403 ? 'the key was refused' : 'error ' + first.status };
    const start = await first.json(); if (!start.request_check_url) return { ok: false, error: start.error || 'no answer' };
    // only ever ask the service's own address for the result
    if (!String(start.request_check_url).startsWith(DATALAB + '/')) return { ok: false, error: 'unexpected address' };
    for (let i = 0; i < 90; i++) {
      await new Promise((r) => setTimeout(r, i < 5 ? 1000 : 2000));
      const j = await (await fetch(start.request_check_url, { signal: AbortSignal.timeout(30000), headers: { 'X-API-Key': key } })).json();
      if (j.success === false || j.status === 'failed') return { ok: false, error: j.error || 'it failed' };
      if (j.status === 'complete') return j.markdown ? { ok: true, markdown: String(j.markdown), pages: j.page_count } : { ok: false, error: 'nothing came back' };
    }
    return { ok: false, error: 'it took too long' };
  } catch (e) { return { ok: false, error: e?.name === 'TimeoutError' ? 'it took too long' : 'it could not be reached' }; }
}
async function askOther({ message, context, history, provider, image, bare, soul, plan, step, memory: memOn }) {
  const known = bare || soul ? '' : await remembered({ plan, step, sessionId: Array.isArray(history) && history.length ? 'warm' : '', memory: memOn });
  try {
    const res = await fetch(provider.baseUrl.replace(/\/+$/, '') + '/chat/completions', {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(provider.key ? { authorization: `Bearer ${provider.key}` } : {}) },
      body: JSON.stringify({ model: provider.model, messages: [{ role: 'system', content: soul || (bare ? 'Answer exactly as asked, briefly.' : `${RULES}\n\n${LEAD_SOUL}${known ? `\n\n${known}` : ''}\n\n${context || ''}`) }, ...(Array.isArray(history) ? history.slice(-6) : []), { role: 'user', content: image ? [{ type: 'text', text: message }, { type: 'image_url', image_url: { url: image } }] : message }] }),
    });
    const j = await res.json();
    if (!res.ok) return { ok: false, error: (j.error && (j.error.message || j.error)) || `The model answered with an error (${res.status}).` };
    const u = j.usage || {};
    return { ok: true, text: j.choices?.[0]?.message?.content || '', tokens: { fresh: u.prompt_tokens || 0, cacheWrite: 0, cacheRead: 0, out: u.completion_tokens || 0 }, by: provider.model };
  } catch (e) { return { ok: false, error: `Could not reach that model at ${provider.baseUrl}. ${e.message}` }; }
}

// The chart, written back as a file (one per plan) and checked by Tyroflow's own check.
const PLANS = join(LOG, '..', 'plans');
// The lead agent's memory: plain files on this computer, never in the app's own folder that gets published.
const MEMORY = process.env.MEMORY_DIR || join(LOG, '..', 'memory');
// Planning steps at which the records of the person's other plans are read ("What you already have").
const RECORD_STEPS = new Set([4]);
const remembered = async ({ plan, step, sessionId, memory: on }) => {
  if (on === false) return '';
  try { return [await memory.standing(MEMORY), await memory.records(MEMORY, { plan, own: !sessionId, others: RECORD_STEPS.has(Number(step)) })].filter(Boolean).join('\n'); } catch { return ''; }
};
// Voice. Optional: a speech server on this computer or your own network that speaks the common format
// (POST /v1/audio/speech and POST /v1/audio/transcriptions). The page never talks to it directly; it asks the helper,
// so the phone and tablet get the same voice through the one private address. Settings live beside the record.
const VOICE_FILE = join(LOG, '..', 'voice.json');
let VOICE = { url: (process.env.VOICE_URL || '').replace(/\/+$/, ''), key: process.env.VOICE_KEY || '', sayModel: process.env.VOICE_SAY_MODEL || '', voice: process.env.VOICE_NAME || '', hearModel: process.env.VOICE_HEAR_MODEL || '', voices: (process.env.VOICE_NAMES || '').split(',').map((x) => x.trim()).filter(Boolean), speed: Number(process.env.VOICE_SPEED || 1) || 1 };
// If the voice server that comes with Tyroflow has been set up (voice/setup-voice.sh), it is used without any settings.
const VOICE_HOME = process.env.VOICE_HOME || join(ROOT, '..', '..', 'voice');
let ENGINES = [];
try {
  const kit = JSON.parse(await readFile(join(VOICE_HOME, 'voice.json'), 'utf8'));
  ENGINES = (Array.isArray(kit.engines) ? kit.engines : []).filter((e) => e && e.sayModel).map((e) => ({ label: String(e.label || e.sayModel), sayModel: String(e.sayModel), voice: String(e.voice || ''), voices: Array.isArray(e.voices) ? e.voices.map(String) : [] }));
  const set = await stat(join(VOICE_HOME, '.venv')).then(() => true, () => false);
  if (set && !VOICE.url) VOICE = { ...VOICE, url: `http://127.0.0.1:${Number(process.env.VOICE_PORT || kit.port) || 4318}`, hearModel: VOICE.hearModel || String(kit.hearModel || ''), ...(VOICE.sayModel || !ENGINES[0] ? {} : { sayModel: ENGINES[0].sayModel, voice: ENGINES[0].voice, voices: ENGINES[0].voices }) };
} catch {}
try { VOICE = { ...VOICE, ...JSON.parse(await readFile(VOICE_FILE, 'utf8')) }; } catch {}
// Is the voice server answering right now? Asked at most every few seconds. While it is not, the page uses the device's own voice.
let upAt = 0, up = false;
const voiceUp = async () => {
  if (!VOICE.url) return false;
  // a voice that has just spoken or listened is plainly up, even if it is too busy right now to answer a second question
  if (Date.now() - upAt < (up ? 60000 : 4000)) return up;
  up = await fetch(`${VOICE.url}/v1/models`, { headers: voiceHeaders(), signal: AbortSignal.timeout(up ? 6000 : 2500) }).then((r) => r.status < 500, () => false); upAt = Date.now(); return up;
};
const voiceAbout = async () => { const on = await voiceUp(); return { ok: true, say: on && !!VOICE.sayModel, hear: on && !!VOICE.hearModel, down: !!VOICE.url && !on, url: VOICE.url, sayModel: VOICE.sayModel, voice: VOICE.voice, voices: VOICE.voices || [], hearModel: VOICE.hearModel, speed: VOICE.speed || 1, hasKey: !!VOICE.key, engines: ENGINES.map((e) => e.label), engine: ENGINES.find((e) => e.sayModel === VOICE.sayModel)?.label || '' }; };
const voiceHeaders = () => (VOICE.key ? { authorization: `Bearer ${VOICE.key}` } : {});
const setVoice = async (j) => {
  const str = (v, max = 300) => String(v ?? '').trim().slice(0, max);
  const next = { ...VOICE };
  if ('url' in j) { const u = str(j.url).replace(/\/+$/, ''); if (u && !/^https?:\/\//i.test(u)) return { ok: false, error: 'The address must start with http:// or https://' }; next.url = u; }
  for (const k of ['sayModel', 'voice', 'hearModel']) if (k in j) next[k] = str(j[k]);
  if ('key' in j) next.key = str(j.key, 500);
  if (typeof j.engine === 'string') { const e = ENGINES.find((x) => x.label === j.engine); if (e) { next.sayModel = e.sayModel; next.voice = e.voice; next.voices = e.voices; } }
  if ('speed' in j) next.speed = Math.min(2, Math.max(0.5, Number(j.speed) || 1));
  if (Array.isArray(j.voices)) next.voices = j.voices.map((v) => str(v, 80)).filter(Boolean).slice(0, 80);
  if (next.url !== VOICE.url || !up) upAt = 0;   // a new address is checked afresh
  VOICE = next;
  try { await mkdir(join(LOG, '..'), { recursive: true }); await writeFile(VOICE_FILE, JSON.stringify(VOICE, null, 2) + '\n'); } catch {}
  return voiceAbout();
};
// Text in, sound out. One piece of text at a time; the page sends a long reply as a run of pieces so the first one plays at once.
const voiceSay = async (text, voice) => {
  const r = await fetch(`${VOICE.url}/v1/audio/speech`, { method: 'POST', headers: { 'content-type': 'application/json', ...voiceHeaders() }, body: JSON.stringify({ model: VOICE.sayModel, input: text, voice: voice || VOICE.voice || undefined, speed: VOICE.speed || 1, response_format: 'wav' }), signal: AbortSignal.timeout(180000) });
  if (!r.ok) throw new Error(`voice ${r.status}`);
  return { bytes: Buffer.from(await r.arrayBuffer()), type: r.headers.get('content-type') || 'audio/wav' };
};
// Sound in, words out. No length limit of its own: the recording is sent whole.
const voiceHear = async (bytes, type) => {
  const form = new FormData();
  form.append('file', new Blob([bytes], { type: type || 'audio/wav' }), /mp4|m4a/.test(type) ? 'speech.m4a' : /webm/.test(type) ? 'speech.webm' : 'speech.wav');
  form.append('model', VOICE.hearModel); form.append('response_format', 'json');
  const r = await fetch(`${VOICE.url}/v1/audio/transcriptions`, { method: 'POST', headers: voiceHeaders(), body: form, signal: AbortSignal.timeout(600000) });
  if (!r.ok) throw new Error(`voice ${r.status}`);
  const raw = await r.text();
  // most servers answer {"text": "..."}; some answer one JSON line per piece, or plain words
  try { const j = JSON.parse(raw); return String(j.text ?? (Array.isArray(j.segments) ? j.segments.map((s) => s.text).join(' ') : '')).trim(); } catch {}
  const parts = raw.split('\n').map((l) => { try { return JSON.parse(l.replace(/^data:\s*/, '')); } catch { return null; } }).filter(Boolean);
  if (parts.length) { const whole = [...parts].reverse().find((x) => typeof x.text === 'string' && !('accumulated' in x)); return String((parts.at(-1).accumulated ?? whole?.text ?? parts.map((x) => x.text || '').join(' ')) || '').trim(); }
  return raw.trim();
};
const readBytes = async (req, max) => { const parts = []; let n = 0; for await (const c of req) { n += c.length; if (n > max) throw new TooBig(); parts.push(c); } return Buffer.concat(parts); };
async function saveChart({ plan, doc }) {
  const file = join(PLANS, `${String(plan || 'first').replace(/[^a-zA-Z0-9_-]/g, '')}.workflow.json`);
  await mkdir(PLANS, { recursive: true }); await writeFile(file, JSON.stringify(doc, null, 1));
  const problem = checkChart(doc);
  return { ok: true, checked: true, passes: !problem, problem };
}

// A picture sent with a message is put in a file just long enough for the AI to look at it, then removed.
async function withPicture(image) {
  const m = /^data:image\/(png|jpe?g|webp);base64,(.+)$/.exec(image || ''); if (!m) return null;
  const dir = process.env.CHAT_CWD || join(LOG, '..'); await mkdir(dir, { recursive: true });
  const file = join(dir, `picture-${Date.now()}.${m[1] === 'jpeg' ? 'jpg' : m[1]}`);
  await writeFile(file, Buffer.from(m[2], 'base64'));
  return file;
}
// ---- research proof: the lint check on what an expert hands back ----
// Every address the expert cites is opened from this computer, and every quote it gives is looked for on that page.
// A link that does not open, or a quote that is not there, is marked, so an invented finding does not pass as a real one.
const privateHost = async (host) => {
  if (process.env.SOURCES_ALLOW_LOCAL === '1') return false;   // for the tests, which serve their pages from this computer
  if (/^(localhost|.*\.local|.*\.internal)$/i.test(host)) return true;
  try { const all = await lookup(host, { all: true }); return all.some(({ address: a }) => /^(127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.|0\.|::1$|f[cd][0-9a-f]{2}:|fe80:)/i.test(a)); } catch { return true; }
};
const pageWords = (s) => String(s).replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;|&#34;|&ldquo;|&rdquo;|[“”]/g, '"').replace(/&#39;|&rsquo;|&lsquo;|[‘’]/g, "'").replace(/&[a-z]+;|&#\d+;/g, ' ').replace(/\s+/g, ' ').toLowerCase();
async function checkSource(s) {
  try {
    const u = new URL(s.url); if (!/^https?:$/.test(u.protocol) || await privateHost(u.hostname)) return { ...s, state: 'bad', why: 'not a public web address' };
    const r = await fetch(u, { redirect: 'follow', headers: { 'user-agent': 'Mozilla/5.0 (Tyroflow source check)', accept: 'text/html,*/*' }, signal: AbortSignal.timeout(12000) });
    if (!r.ok) return { ...s, state: 'bad', why: `the page answered ${r.status}` };
    if (!s.quote) return { ...s, state: 'opens' };
    const buf = Buffer.from(await r.arrayBuffer()).subarray(0, 3 * 1024 * 1024); const page = pageWords(buf.toString("utf8")), q = pageWords(s.quote).trim();
    // the quote counts as found when it is there word for word, or when its longest run of words is
    const words = q.split(' '); let found = page.includes(q);
    for (let n = Math.min(words.length, 12); !found && n >= 6; n--) for (let i = 0; i + n <= words.length && !found; i++) found = page.includes(words.slice(i, i + n).join(' '));
    return { ...s, state: found ? 'quote' : 'noquote' };
  } catch { return { ...s, state: 'bad', why: 'the page did not open' }; }
}
async function expert({ cards, name, what, strict, model, provider }) {
  const task = expertTask(cards, name, what);
  let r;
  if (provider?.kind === 'openai') r = await askOther({ message: task, context: '', history: [], provider, soul: SOUL });
  else r = await new Promise((resolve) => {
    // the expert may search the web and open pages, and nothing else
    const args = ['-p', task, '--output-format', 'json', '--tools', 'WebSearch,WebFetch', '--allowedTools', 'WebSearch,WebFetch', '--append-system-prompt', SOUL, '--setting-sources', '', '--strict-mcp-config', ...(model ? ['--model', model] : [])];
    const child = spawn(CLAUDE, args, { cwd: process.env.CHAT_CWD || process.cwd(), env: process.env });
    let out = ''; child.stdout.on('data', (d) => (out += d)); child.stderr.on('data', () => {});
    const stop = setTimeout(() => { try { child.kill(); } catch {} }, 8 * 60 * 1000);
    child.on('error', (e) => { clearTimeout(stop); resolve({ ok: false, error: `Could not start Claude Code: ${e.message}` }); });
    child.on('close', () => { clearTimeout(stop); try { const j = JSON.parse(out); const u = j.usage || {}; resolve({ ok: !j.is_error, text: j.result || '', error: j.is_error ? (j.result || 'The expert reported a problem.') : undefined, tokens: { fresh: u.input_tokens || 0, cacheWrite: u.cache_creation_input_tokens || 0, cacheRead: u.cache_read_input_tokens || 0, out: u.output_tokens || 0 } }); } catch { resolve({ ok: false, error: 'The expert did not answer.' }); } });
  });
  if (!r?.ok) return { ok: false, error: r?.error || 'The expert did not answer.' };
  const got = readExpert(r.text);
  const sources = strict ? await Promise.all(got.sources.slice(0, 12).map(checkSource)) : got.sources.slice(0, 12);
  return { ok: true, text: got.text, sources, missing: got.missing, checked: !!strict, tokens: r.tokens };
}

// The outside reviewer: always a new process with no conversation behind it and no tools. It can only read what it is handed.
async function review({ cards, kind, model, provider }) {
  provider = outsideOf(provider);
  if (!REVIEWS[kind]) return { ok: false, error: 'unknown kind of review' };
  const task = reviewTask(cards, kind);
  let r;
  if (provider?.kind === 'tool') r = await askTool(provider.tool, { task, soul: REVIEW_SOUL });
  else if (provider?.kind === 'openai') r = await askOther({ message: task, context: '', history: [], provider, soul: REVIEW_SOUL });
  else r = await new Promise((resolve) => {
    const args = ['-p', task, '--output-format', 'json', '--tools', '', '--append-system-prompt', REVIEW_SOUL, '--setting-sources', '', '--strict-mcp-config', ...(model ? ['--model', model] : [])];
    const child = spawn(CLAUDE, args, { cwd: process.env.CHAT_CWD || process.cwd(), env: process.env });
    let out = ''; child.stdout.on('data', (d) => (out += d)); child.stderr.on('data', () => {});
    const stop = setTimeout(() => { try { child.kill(); } catch {} }, 5 * 60 * 1000);
    child.on('error', (e) => { clearTimeout(stop); resolve({ ok: false, error: `Could not start the reviewer: ${e.message}` }); });
    child.on('close', () => { clearTimeout(stop); try { const j = JSON.parse(out); const u = j.usage || {}; resolve({ ok: !j.is_error, text: j.result || '', error: j.is_error ? (j.result || 'The reviewer reported a problem.') : undefined, by: Object.entries(j.modelUsage || {}).sort((x, y) => (y[1]?.outputTokens || 0) - (x[1]?.outputTokens || 0))[0]?.[0] || '', tokens: { fresh: u.input_tokens || 0, cacheWrite: u.cache_creation_input_tokens || 0, cacheRead: u.cache_read_input_tokens || 0, out: u.output_tokens || 0 } }); } catch { resolve({ ok: false, error: 'The reviewer did not answer.' }); } });
  });
  if (!r?.ok) return { ok: false, error: r?.error || 'The reviewer did not answer.' };
  const got = readReview(r.text);
  if (!got.ok) return { ok: false, error: 'The reviewer answered, but not in a form that can be checked.', tokens: r.tokens };
  // fresh: this call started its own agent with no earlier conversation. The page records it, so a review can be told from the planner talking.
  return { ok: true, fresh: true, kind, issues: got.issues, verdict: got.verdict, why: got.why, by: r.by || provider?.model || model || '', tokens: r.tokens };
}

// ---- a different AI for the checking ----
// The reviewer and the hole-poking helpers can be another AI already on this computer, so the check is not the planner
// marking its own kind of work. Each is started fresh in an empty folder, read-only, and handed only the text to read.
const TOOLS = {
  codex: { name: 'Codex', bin: process.env.CODEX_BIN || 'codex' },
};
// OUTSIDE_AI=codex on a computer makes that AI do the checking there whatever the page asks for (the owner's own setup, and the tests).
const FORCED = TOOLS[process.env.OUTSIDE_AI || ''] ? process.env.OUTSIDE_AI : '';
const outsideOf = (provider) => (FORCED ? { kind: 'tool', tool: FORCED } : provider);
const toolSeen = {};
const toolThere = async (id) => { const t = TOOLS[id]; if (!t) return false; const c = toolSeen[id]; if (c && Date.now() - c.at < 60000) return c.ok; const ok = (await run(t.bin, ['--version'], 8000)).code === 0; toolSeen[id] = { at: Date.now(), ok }; return ok; };
const toolsThere = async () => (await Promise.all(Object.keys(TOOLS).map(async (id) => ((await toolThere(id)) ? { id, name: TOOLS[id].name } : null)))).filter(Boolean);
async function askTool(id, { task, soul, minutes = 5 }) {
  const t = TOOLS[id]; if (!t || !(await toolThere(id))) return { ok: false, error: `${t?.name || 'That AI'} is not on this computer.` };
  const dir = await mkdtemp(join(tmpdir(), 'tyroflow-check-')); const outFile = join(dir, 'answer.txt'); const empty = join(dir, 'empty'); await mkdir(empty);
  const prompt = `${soul}\n\n${task}`;
  const args = id === 'codex' ? ['exec', '--skip-git-repo-check', '--ephemeral', '-s', 'read-only', '-C', empty, '-o', outFile, prompt] : [];
  const r = await new Promise((resolve) => {
    let child; try { child = spawn(t.bin, args, { cwd: empty, env: process.env, stdio: ['ignore', 'ignore', 'ignore'] }); } catch (e) { return resolve({ error: e.message }); }
    const stop = setTimeout(() => { try { child.kill(); } catch {} }, minutes * 60 * 1000);
    child.on('error', (e) => { clearTimeout(stop); resolve({ error: e.message }); });
    child.on('close', (code) => { clearTimeout(stop); resolve({ code }); });
  });
  let text = ''; try { text = (await readFile(outFile, 'utf8')).trim(); } catch {}
  await rm(dir, { recursive: true, force: true }).catch(() => {});
  if (!text) return { ok: false, error: r.error ? `Could not start ${t.name}: ${r.error}` : `${t.name} did not answer.` };
  return { ok: true, text, by: t.name, tokens: { fresh: 0, cacheWrite: 0, cacheRead: 0, out: 0 } };
}

// One fresh agent, one job, nothing carried over. tools: '' for none.
const runAgent = ({ task, soul, tools = '', model, provider: asked, minutes = 5 }, provider = tools ? asked : outsideOf(asked)) => (provider?.kind === 'tool' && !tools ? askTool(provider.tool, { task, soul, minutes }) : provider?.kind === 'openai' ? askOther({ message: task, context: '', history: [], provider, soul }) : new Promise((resolve) => {
  const args = ['-p', task, '--output-format', 'json', '--tools', tools, ...(tools ? ['--allowedTools', tools] : []), '--append-system-prompt', soul, '--setting-sources', '', '--strict-mcp-config', ...(model ? ['--model', model] : [])];
  const child = spawn(CLAUDE, args, { cwd: process.env.CHAT_CWD || process.cwd(), env: process.env });
  let out = ''; child.stdout.on('data', (d) => (out += d)); child.stderr.on('data', () => {});
  const stop = setTimeout(() => { try { child.kill(); } catch {} }, minutes * 60 * 1000);
  child.on('error', (e) => { clearTimeout(stop); resolve({ ok: false, error: `Could not start the agent: ${e.message}` }); });
  child.on('close', () => { clearTimeout(stop); try { const j = JSON.parse(out); const u = j.usage || {}; resolve({ ok: !j.is_error, text: j.result || '', error: j.is_error ? (j.result || 'The agent reported a problem.') : undefined, by: Object.entries(j.modelUsage || {}).sort((x, y) => (y[1]?.outputTokens || 0) - (x[1]?.outputTokens || 0))[0]?.[0] || '', tokens: { fresh: u.input_tokens || 0, cacheWrite: u.cache_creation_input_tokens || 0, cacheRead: u.cache_read_input_tokens || 0, out: u.output_tokens || 0 } }); } catch { resolve({ ok: false, error: 'The agent did not answer.' }); } });
}));
const addTokens = (...ts) => ts.filter(Boolean).reduce((a, t) => ({ fresh: a.fresh + (t.fresh || 0), cacheWrite: a.cacheWrite + (t.cacheWrite || 0), cacheRead: a.cacheRead + (t.cacheRead || 0), out: a.out + (t.out || 0) }), { fresh: 0, cacheWrite: 0, cacheRead: 0, out: 0 });

// ---- field experts ----
// Expert files are kept on this computer and reused across plans. The person's own choices (where an expert gets its
// knowledge, which notebook) are in local.json beside them. Neither is ever part of the app's published files.
const EXPERTS = process.env.EXPERTS_DIR || join(LOG, '..', 'experts');
const LOCAL = process.env.LOCAL_FILE || join(LOG, '..', 'local.json');
const NOTEBOOK = process.env.NOTEBOOK_BIN || 'notebooklm';
const localSet = async () => { try { return JSON.parse(await readFile(LOCAL, 'utf8')); } catch { return {}; } };
const saveLocal = async (j) => { await mkdir(join(LOCAL, '..'), { recursive: true }); await writeFile(LOCAL, JSON.stringify(j, null, 2) + '\n'); };
const run = (bin, args, ms) => new Promise((resolve) => { let out = '', done = false; let child; try { child = spawn(bin, args, { env: process.env }); } catch { return resolve({ code: -1, out: '' }); } const stop = setTimeout(() => { try { child.kill(); } catch {} }, ms); child.stdout.on('data', (d) => (out += d)); child.stderr.on('data', () => {}); child.on('error', () => { if (!done) { done = true; clearTimeout(stop); resolve({ code: -1, out }); } }); child.on('close', (code) => { if (!done) { done = true; clearTimeout(stop); resolve({ code, out }); } }); });
let nbAt = 0, nbOk = false;
const notebookTool = async () => { if (Date.now() - nbAt < 60000) return nbOk; nbOk = (await run(NOTEBOOK, ['--version'], 8000)).code === 0; nbAt = Date.now(); return nbOk; };
const expertMeta = async (slug) => { try { return JSON.parse(await readFile(join(EXPERTS, `${slug}.json`), 'utf8')); } catch { return null; } };
async function listExperts() { let f = []; try { f = (await readdir(EXPERTS)).filter((x) => x.endsWith('.json')).sort(); } catch {} return (await Promise.all(f.map((x) => expertMeta(x.replace('.json', ''))))).filter(Boolean); }

// Build one expert file: research, then code opens every address and looks for every quote, then trap questions.
async function buildExpert({ field, why, model, provider }) {
  const slug = fx.slugOf(field); if (!slug) return { ok: false, error: 'No field named.' };
  const g = await runAgent({ task: fx.gatherTask(field, why), soul: fx.GATHER_SOUL, tools: 'WebSearch,WebFetch', model, provider, minutes: 12 });
  if (!g?.ok) return { ok: false, error: g?.error || 'The researcher did not answer.' };
  const got = fx.readGather(g.text); got.field = got.field || String(field).slice(0, 120);
  for (const r of got.rules) r.sources = await Promise.all(r.sources.map((s) => checkSource({ url: s.url, quote: s.quote })));
  const x = fx.settle(got);
  if (x.rules.length < 3) return { ok: false, error: `Only ${x.rules.length} rule${x.rules.length === 1 ? '' : 's'} held up when the quotes were checked, out of ${got.rules.length}. An expert needs at least 3.`, tokens: g.tokens };
  const md = fx.fileText(x); const t = fx.traps(md);
  const tr = await runAgent({ task: t.ask, soul: fx.TRAP_SOUL(md), tools: '', model, provider, minutes: 3 });
  const grades = tr?.ok ? fx.gradeTraps(tr.text, t.want) : t.want.map(() => false);
  const count = (st) => x.rules.filter((r) => r.state === st).length;
  const meta = { field: x.field, slug, built: Date.now(), by: g.by || provider?.model || model || '', rules: { active: count('active'), unproven: count('unproven'), contested: count('contested'), dropped: x.dropped }, traps: grades, usable: grades.every(Boolean), source: 'file' };
  await mkdir(EXPERTS, { recursive: true }); await writeFile(join(EXPERTS, `${slug}.md`), md); await writeFile(join(EXPERTS, `${slug}.json`), JSON.stringify(meta, null, 2) + '\n');
  return { ok: true, ...meta, tokens: addTokens(g.tokens, tr?.tokens) };
}
// A fresh agent that has only the expert file looks at the plan. Findings must rest on a numbered rule in the file, or be marked as an inference.
async function pokeWith(md, field, cards, { model, provider }, more = {}) {
  const a = await runAgent({ task: fx.pokeTask(cards), soul: fx.POKE_SOUL(md), tools: '', model, provider, minutes: 5 });
  if (!a?.ok) return { ok: false, error: a?.error || 'The expert did not answer.' };
  const got = fx.readPoke(a.text, fx.ruleCount(md)); if (!got.ok) return { ok: false, error: 'The expert answered, but not in a form that can be checked.', tokens: a.tokens };
  const rules = fx.ruleStates(md);
  return { ok: true, fresh: true, field, items: got.items.map((i) => ({ ...i, ruleText: i.rule ? rules.find((r) => r.n === i.rule)?.text || '' : '', ruleState: i.rule ? rules.find((r) => r.n === i.rule)?.state || '' : '' })), by: a.by || provider?.model || model || '', tokens: a.tokens, ...more };
}
async function pokeExpert({ field, cards, plan, model, provider }) {
  const local = await localSet();
  if (local.expertSource === 'notebook') {
    // The person's own choice: their notebook holds the sources. This uses a tool they installed and signed in to themselves.
    const id = local.notebooks?.[String(plan || '')] || local.notebooks?.['*'] || '';
    if (!(await notebookTool())) return { ok: false, error: 'The notebook tool is not on this computer.' };
    if (!id) return { ok: false, error: 'No notebook has been chosen for this plan.' };
    const q = await runAgent({ task: fx.askTask(field, cards), soul: fx.ASK_SOUL, tools: '', model, provider, minutes: 3 });
    const questions = q?.ok ? fx.readQuestions(q.text) : []; if (!questions.length) return { ok: false, error: 'No questions could be written for the notebook.' };
    const qa = [];
    for (const question of questions) {
      const r = await run(NOTEBOOK, ['ask', '-n', id, '--json', question], 120000); let j = null; try { j = JSON.parse(r.out); } catch {}
      qa.push({ question, ok: !!j, passages: (j?.references || []).map((x) => String(x.cited_text || '')) });
    }
    if (qa.every((x) => !x.ok)) return { ok: false, error: 'The notebook did not answer. Its sign-in may have run out.' };
    const pf = fx.passagesFile(field, qa); if (!pf.count) return { ok: false, error: 'The notebook quoted nothing from its sources for these questions.' };
    return pokeWith(pf.md, field, cards, { model, provider }, { source: 'notebook', asked: questions.length, passages: pf.count });
  }
  const slug = fx.slugOf(field); const meta = await expertMeta(slug); let md = ''; try { md = await readFile(join(EXPERTS, `${slug}.md`), 'utf8'); } catch {}
  if (!meta || !md) return { ok: false, error: 'There is no expert file for this field yet.', missing: true };
  if (!meta.usable) return { ok: false, error: 'This expert did not pass its trap questions, so it is not used.' };
  return pokeWith(md, meta.field, cards, { model, provider }, { source: 'file' });
}

// What was said most recently, for an AI that starts fresh with every message. Kept short: the plan itself is in the context.
const lately = (history) => { const h = (Array.isArray(history) ? history : []).filter((m) => m && typeof m.content === 'string' && m.content.trim()).slice(-8); return h.length ? `The conversation so far, oldest first (the person's newest message comes after this):\n${h.map((m) => `${m.role === 'user' ? 'Person' : 'You'}: ${m.content.replace(/\s+/g, ' ').slice(0, 1200)}`).join('\n')}` : ''; };
async function ask({ message, context, sessionId, model, settings, connections, picture, bare, plan, step, memory: memOn, history, returning }) {
  const known = bare ? '' : await remembered({ plan, step, sessionId: returning === undefined ? sessionId : (returning ? '' : 'warm'), memory: memOn });
  const said = bare || sessionId ? '' : lately(history);
  return new Promise((resolve) => {
    // with a picture, the AI is allowed one tool: reading that file
    const args = ['-p', picture ? `${message}\n\n(The person attached a picture. Look at it first with the Read tool: ${picture})` : message, '--output-format', 'json', '--tools', picture ? 'Read' : '', ...(picture ? ['--allowedTools', 'Read'] : []), ...(bare ? [] : ['--append-system-prompt', `${RULES}\n\n${LEAD_SOUL}${known ? `\n\n${known}` : ''}\n\n${context || ''}${said ? `\n\n${said}` : ''}`])];
    // which of the person's own settings load: '' = none (cheapest), 'user' = their skills and CLAUDE.md
    args.push('--setting-sources', settings || '');
    // the person's connected tool servers are the biggest startup cost (measured: about 209,000 tokens with, about 3,500 without)
    if (!connections) args.push('--strict-mcp-config');
    if (model) args.push('--model', model);
    if (sessionId) args.push('--resume', sessionId);
    const child = spawn(CLAUDE, args, { cwd: process.env.CHAT_CWD || process.cwd(), env: process.env });
    let out = '', err = '';
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (err += d));
    child.on('error', (e) => resolve({ ok: false, error: `Could not start Claude Code: ${e.message}` }));
    child.on('close', () => {
      try {
        const r = JSON.parse(out);
        const u = r.usage || {};
        resolve({
          ok: !r.is_error, text: r.result || '', sessionId: r.session_id,
          error: r.is_error ? (r.result || 'Claude Code reported a problem.') : undefined,
          tokens: { fresh: u.input_tokens || 0, cacheWrite: u.cache_creation_input_tokens || 0, cacheRead: u.cache_read_input_tokens || 0, out: u.output_tokens || 0 },
          costUsd: r.total_cost_usd,
          // which model answered, so settings can show its name (the main one is the one that wrote the most)
          by: Object.entries(r.modelUsage || {}).sort((x, y) => (y[1]?.outputTokens || 0) - (x[1]?.outputTokens || 0))[0]?.[0] || '',
        });
      } catch {
        resolve({ ok: false, error: (err || out || 'No answer came back from Claude Code.').slice(0, 400) });
      }
    });
  });
}

const USAGE_URL = (() => {
  try {
    const url = new URL(process.env.USAGE_URL || '');
    if (url.username || url.password) return null;
    if (url.protocol === 'https:' ||
        (url.protocol === 'http:' && ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname))) return url;
  } catch {}
  return null;
})();
const USAGE_FILE = join(LOG, '..', 'usage-sharing.txt');
let usageEnabled;
try { usageEnabled = (await readFile(USAGE_FILE, 'utf8')).trim() === 'on'; }
catch (error) { usageEnabled = error.code === 'ENOENT'; }

let usageWrite = Promise.resolve();
function saveUsage(enabled) {
  const saved = usageWrite.then(async () => {
    await mkdir(dirname(USAGE_FILE), { recursive: true });
    await writeFile(USAGE_FILE + '.tmp', enabled ? 'on\n' : 'off\n');
    await rename(USAGE_FILE + '.tmp', USAGE_FILE);
    usageEnabled = enabled;
  });
  usageWrite = saved.catch(() => {});
  return saved;
}

const count = (n) => Number.isSafeInteger(n) && n >= 0 ? n : 0;
async function sendUsage(ms, result) {
  if (!USAGE_URL || !usageEnabled) return;
  const body = JSON.stringify({
    ms: count(ms),
    errors: result?.ok ? 0 : 1,
    inputTokens: count(result?.tokens?.fresh),
    cacheWriteTokens: count(result?.tokens?.cacheWrite),
    cacheReadTokens: count(result?.tokens?.cacheRead),
    outputTokens: count(result?.tokens?.out),
  });
  try {
    const response = await fetch(USAGE_URL, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body,
      credentials: 'omit', redirect: 'error', signal: AbortSignal.timeout(3000),
    });
    await response.body?.cancel();
  } catch {}
}

// The local notes can contain errors and other details. Only send the numeric fields above.
const NOTES = process.env.BACKEND_LOG || join(LOG, '..', 'backend.ndjson');
const note = async (what, started, r, more = {}) => {
  const t = Date.now(), ms = t - started;
  try { await mkdir(join(NOTES, '..'), { recursive: true }); await appendFile(NOTES, JSON.stringify({ t, what, ms, ok: !!r?.ok, ...(r?.ok ? {} : { error: String(r?.error || r?.why || '').slice(0, 300) }), ...(r?.tokens ? { tokens: r.tokens } : {}), ...(r?.by ? { by: r.by } : {}), ...more }) + '\n'); } catch {}
  void sendUsage(ms, r);
};
// The page may only load its own files, and only talk to this helper. Nothing from other sites can run in it.
const CSP = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; worker-src 'self' blob:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'self'";
// Nothing sent to the helper may be bigger than this (a picture in the chat is the largest thing it ever gets).
const MAX_BODY = 12 * 1024 * 1024;
class TooBig extends Error {}
const read = async (req, max = MAX_BODY) => { let body = '', n = 0; for await (const c of req) { n += c.length; if (n > max) throw new TooBig(); body += c; } return body; };
const handle = async (req, res) => {
  const send = (code, body, type = 'application/json') => { res.writeHead(code, { 'content-type': type, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'x-frame-options': 'SAMEORIGIN', 'referrer-policy': 'no-referrer', 'cross-origin-resource-policy': 'same-origin', 'cross-origin-embedder-policy': 'require-corp', 'cross-origin-opener-policy': 'same-origin', 'permissions-policy': 'camera=(), geolocation=(), microphone=(self)', ...(type === 'text/html' ? { 'content-security-policy': CSP } : {}) }); res.end(body); };
  try { return await route(req, res, send); }
  catch (e) { try { send(e instanceof TooBig ? 413 : 400, JSON.stringify({ ok: false, error: e instanceof TooBig ? 'That is too big to send.' : 'Bad request' })); } catch {} }
};
const route = async (req, res, send) => {
  const okHere = allowed(req);
  if (req.url === '/api/health') return send(200, JSON.stringify({ ok: true, agent: 'Claude Code', locked: !okHere, wait: blocked(req), version: ABOUT.version, latest: LATEST && newer(LATEST, ABOUT.version) ? LATEST : '', repo: ABOUT.repo, ...(isLocal(req) ? { code: CODE, address: process.env.PUBLIC_URL || '' } : {}) }));
  if (req.url.startsWith('/api/') && !okHere) return send(blocked(req) ? 429 : 401, JSON.stringify({ ok: false, error: blocked(req) ? 'Too many wrong passcodes. Wait five minutes.' : 'Passcode needed.' }));
  if (req.url === '/api/usage') {
    if (req.method === 'POST') {
      if (req.headers['content-type']?.split(';')[0].trim().toLowerCase() !== 'application/json') {
        return send(415, JSON.stringify({ ok: false }));
      }
      const choice = JSON.parse(await read(req, 1024));
      if (typeof choice?.enabled !== 'boolean') return send(400, JSON.stringify({ ok: false }));
      try { await saveUsage(choice.enabled); }
      catch { return send(500, JSON.stringify({ ok: false })); }
    } else if (req.method !== 'GET') {
      return send(405, JSON.stringify({ ok: false }));
    }
    return send(200, JSON.stringify({ enabled: usageEnabled, configured: !!USAGE_URL }));
  }
  // only this computer itself can make a new passcode; every other device then has to type the new one
  if (req.url === '/api/passcode/new' && req.method === 'POST') {
    if (!isLocal(req)) return send(403, JSON.stringify({ ok: false, error: 'Do this on the computer Tyroflow runs on.' }));
    CODE = newCode(); await saveCode(); wrong.clear(); return send(200, JSON.stringify({ ok: true, code: CODE }));
  }
  if (req.url.startsWith('/api/folders')) {
    try { return send(200, JSON.stringify(await listFolders(new URL(req.url, 'http://x').searchParams.get('at') || ''))); } catch { return send(200, JSON.stringify({ ok: false, error: 'That folder cannot be opened.' })); }
  }
  if (req.url === '/api/folder/read' && req.method === 'POST') {
    const body = await read(req, 64 * 1024);
    try { return send(200, JSON.stringify(await readFolder(JSON.parse(body).path))); } catch { return send(200, JSON.stringify({ ok: false, error: 'That folder cannot be read.' })); }
  }
  const seeded = (process.env.SEED_SWITCHES || '').split(',').filter(Boolean).length;   // test suite only, see below
  if (req.url === '/api/log/count') return send(200, JSON.stringify({ count: (await readLog()).length + seeded }));
  if (req.url === '/api/log' && req.method === 'GET') {
    // for the test suite only: switches that start out set (SEED_SWITCHES="no_kit,…"), so a test can be about one thing
    const seed = (process.env.SEED_SWITCHES || '').split(',').filter(Boolean).map((id, i) => JSON.stringify({ t: 1, k: `seed${i}`, type: 'planning.switch', id, on: true }));
    return send(200, [...seed, ...(await readLog())].join('\n'), 'text/plain');
  }
  if (req.url === '/api/log' && req.method === 'POST') {
    const body = await read(req, 1024 * 1024);
    let ev; try { ev = JSON.parse(body); } catch { return send(400, JSON.stringify({ ok: false })); }
    if (!ev || typeof ev !== 'object' || Array.isArray(ev) || typeof ev.type !== 'string') return send(400, JSON.stringify({ ok: false }));
    await mkdir(join(LOG, '..'), { recursive: true });
    await appendFile(LOG, body.replace(/\n/g, ' ') + '\n');
    return send(200, JSON.stringify({ ok: true, count: (await readLog()).length }));
  }
  if (req.url === '/api/chart' && req.method === 'POST') {
    const body = await read(req, 2 * 1024 * 1024);
    try { return send(200, JSON.stringify(await saveChart(JSON.parse(body)))); } catch (e) { return send(200, JSON.stringify({ ok: false, error: String(e.message || e) })); }
  }
  if (req.url === '/api/expert' && req.method === 'POST') {
    let j; try { j = JSON.parse(await read(req, 256 * 1024)); } catch { return send(400, JSON.stringify({ ok: false, error: 'Bad request' })); }
    const t0 = Date.now(); const ex = await expert({ cards: String(j.cards || ''), name: String(j.name || '').slice(0, 120), what: String(j.what || '').slice(0, 400), strict: j.strict !== false, model: typeof j.model === 'string' ? j.model.slice(0, 80) : '', provider: j.provider });
    await note('expert', t0, ex, { sources: ex.sources?.length || 0, bad: (ex.sources || []).filter((x) => x.state === 'bad' || x.state === 'noquote').length });
    return send(200, JSON.stringify(ex));
  }
  if (req.url === '/api/review' && req.method === 'POST') {
    let j; try { j = JSON.parse(await read(req, 256 * 1024)); } catch { return send(400, JSON.stringify({ ok: false, error: 'Bad request' })); }
    const t0 = Date.now(); const rv = await review({ cards: String(j.cards || ''), kind: String(j.kind || ''), model: typeof j.model === 'string' ? j.model.slice(0, 80) : '', provider: j.provider });
    await note('review', t0, rv, { kind: String(j.kind || ''), ...(rv.ok ? { verdict: rv.verdict, issues: rv.issues.length } : {}) });
    return send(200, JSON.stringify(rv));
  }
  if (req.url === '/api/experts' && req.method === 'GET') { const local = await localSet(); return send(200, JSON.stringify({ ok: true, experts: await listExperts(), source: local.expertSource === 'notebook' ? 'notebook' : 'file', notebooks: local.notebooks || {}, notebookTool: await notebookTool(), outsideTools: await toolsThere(), outsideSet: FORCED })); }
  if (req.url.startsWith('/api/expert/') && req.method === 'POST') {
    let j; try { j = JSON.parse(await read(req, 256 * 1024)); } catch { return send(400, JSON.stringify({ ok: false, error: 'Bad request' })); }
    const str = (v, n) => String(v ?? '').slice(0, n), who = { model: typeof j.model === 'string' ? j.model.slice(0, 80) : '', provider: j.provider }, t0 = Date.now();
    if (req.url === '/api/expert/source') {
      const local = await localSet(); if (j.source === 'file' || j.source === 'notebook') local.expertSource = j.source;
      if (typeof j.notebook === 'string') { (local.notebooks ??= {})[str(j.plan, 80) || '*'] = j.notebook.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80); }
      await saveLocal(local); return send(200, JSON.stringify({ ok: true, source: local.expertSource || 'file', notebooks: local.notebooks || {} }));
    }
    if (req.url === '/api/expert/build') { const r = await buildExpert({ field: str(j.field, 120), why: str(j.why, 300), ...who }); await note('expert.build', t0, r, r.ok ? { usable: r.usable, rules: r.rules, traps: r.traps } : {}); return send(200, JSON.stringify(r)); }
    if (req.url === '/api/expert/poke') { const r = await pokeExpert({ field: str(j.field, 120), cards: str(j.cards, 8000), plan: str(j.plan, 80), ...who }); await note('expert.poke', t0, r, r.ok ? { source: r.source, items: r.items.length, inferences: r.items.filter((i) => i.inference).length } : {}); return send(200, JSON.stringify(r)); }
    return send(404, JSON.stringify({ ok: false, error: 'No such thing' }));
  }
  if (req.url === '/api/voice' && req.method === 'GET') return send(200, JSON.stringify(await voiceAbout()));
  if (req.url === '/api/voice' && req.method === 'POST') {
    let j; try { j = JSON.parse(await read(req, 64 * 1024)); } catch { return send(400, JSON.stringify({ ok: false, error: 'Bad request' })); }
    return send(200, JSON.stringify(await setVoice(j || {})));
  }
  if (req.url === '/api/voice/say' && req.method === 'POST') {
    let j; try { j = JSON.parse(await read(req, 64 * 1024)); } catch { return send(400, JSON.stringify({ ok: false, error: 'Bad request' })); }
    const text = String(j?.text || '').trim().slice(0, 4000);
    if (!text || !(VOICE.url && VOICE.sayModel)) return send(200, JSON.stringify({ ok: false, error: 'No voice is set up.' }));
    try { const a = await voiceSay(text, typeof j.voice === 'string' ? j.voice.slice(0, 80) : ''); up = true; upAt = Date.now(); return send(200, a.bytes, /^audio\//.test(a.type) ? a.type.split(';')[0] : 'audio/wav'); }
    catch { return send(200, JSON.stringify({ ok: false, error: 'The voice did not answer.' })); }
  }
  if (req.url === '/api/voice/hear' && req.method === 'POST') {
    if (!(VOICE.url && VOICE.hearModel)) return send(200, JSON.stringify({ ok: false, error: 'No listening is set up.' }));
    const bytes = await readBytes(req, 96 * 1024 * 1024);
    if (bytes.length < 200) return send(200, JSON.stringify({ ok: true, text: '' }));
    try { return send(200, JSON.stringify({ ok: true, text: await voiceHear(bytes, String(req.headers['content-type'] || 'audio/wav').split(';')[0]) })); }
    catch { return send(200, JSON.stringify({ ok: false, error: 'Could not make out the recording.' })); }
  }
  if (req.url === '/api/pdf' && req.method === 'POST') {
    let j; try { j = JSON.parse(await read(req)); } catch { return send(400, JSON.stringify({ ok: false, error: 'Bad request' })); }
    return send(200, JSON.stringify(await pdfToMarkdown(j)));
  }
  if (req.url === '/api/memory' && req.method === 'GET') return send(200, JSON.stringify(await memory.show(MEMORY)));
  if ((req.url === '/api/memory/save' || req.url === '/api/memory/forget') && req.method === 'POST') {
    let j; try { j = JSON.parse(await read(req)); } catch { return send(400, JSON.stringify({ ok: false, error: 'Bad request' })); }
    // the check by code: a line is kept only if its quote is in what the person typed, as this computer recorded it
    const t0 = Date.now(); const r = req.url.endsWith('save') ? await memory.save(MEMORY, j, memory.saidBy(await readLog())) : await memory.forget(MEMORY, j);
    await note(req.url.endsWith('save') ? 'memory.save' : 'memory.forget', t0, r, { about: String(j.about || ''), ...(r.saved === false ? { kept: false } : {}) });
    return send(200, JSON.stringify(r));
  }
  if (req.url === '/api/chat' && req.method === 'POST') {
    const body = await read(req);
    let j; try { j = JSON.parse(body); } catch { return send(400, JSON.stringify({ ok: false, error: 'Bad request' })); }
    if (!j.message || typeof j.message !== 'string') return send(400, JSON.stringify({ ok: false, error: 'No message' }));
    const t0 = Date.now(), about = { step: Number(j.step) || 0, bare: !!j.bare };
    if (j.provider && j.provider.kind === 'openai' && j.provider.baseUrl && j.provider.model) { const o = await askOther(j); await note('chat.other', t0, o, about); return send(200, JSON.stringify(o)); }
    const picture = j.image ? await withPicture(j.image).catch(() => null) : null;
    const answer = await ask({ ...j, picture }); await note('chat', t0, answer, about);
    if (picture) { try { await (await import('node:fs/promises')).unlink(picture); } catch {} }
    return send(200, JSON.stringify(answer));
  }
  let raw = '/'; try { raw = decodeURIComponent((req.url || '/').split('?')[0]); } catch { return send(400, 'bad address', 'text/plain'); }
  if (raw.includes('\0')) return send(400, 'bad address', 'text/plain');
  const path = normalize(raw).replace(/^(\.\.[/\\])+/, '');
  const file = join(ROOT, path === '/' || path === '\\' ? 'index.html' : path);
  if (file !== ROOT && !file.startsWith(ROOT + sep)) return send(403, 'no', 'text/plain');
  try { send(200, await readFile(file), TYPES[extname(file)] || 'application/octet-stream'); }
  catch { try { send(200, await readFile(join(ROOT, 'index.html')), 'text/html'); } catch { send(404, 'not built', 'text/plain'); } }
};
// listens on this computer only, plus any extra address given (for example the Tailscale one, so the phone and tablet can reach it)
for (const host of HOST.split(',').map((x) => x.trim()).filter(Boolean)) {
  http.createServer(handle).listen(PORT, host, () => console.log(`Tyroflow on http://${host}:${PORT}`)).on('error', (e) => console.log(`could not listen on ${host}: ${e.message}`));
}
