// The lead agent's memory. Code does the saving and the checking; the AI only proposes a line.
//
// Three kinds of file, all plain text a person can open:
//   person.md   who this person is and how they like to work      (read with every message)
//   lessons.md  corrections the person had to make                 (read with every message)
//   plans/<plan>.md  what was decided and ruled out in one plan    (read only when a step needs it)
// index.md lists what exists, as links only. proof.ndjson keeps, for every line, the person's own words it came from.
//
// What keeps it small and right, all by code:
//   - a line is saved only if the quote given with it is word for word in something the person typed
//   - a line that replaces an older one removes the older one, so two answers never sit side by side
//   - each file has a size cap; over the cap the save is refused
//   - after each save the file is read back to confirm the line is there
// Run `node memory.mjs check [folder]` to check a memory folder without changing it.
import { listOwn, readOwn, writeOwn } from './own-files.mjs';
import { join } from 'node:path';

export const CAPS = { person: 1200, lessons: 1200, plan: 3000 };   // characters per file
export const LINE_MAX = 220;
const norm = (s) => String(s || '').toLowerCase().replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, ' ').trim();
const safePlan = (p) => String(p || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80);
const fileOf = (dir, about, plan) => (about === 'plan' ? join(dir, 'plans', `${safePlan(plan)}.md`) : join(dir, `${about}.md`));
const linesOf = (text) => String(text || '').split('\n').map((l) => l.trim()).filter((l) => l.startsWith('- ')).map((l) => l.slice(2).trim()).filter(Boolean);
const textOf = (lines) => lines.map((l) => `- ${l}`).join('\n') + (lines.length ? '\n' : '');
const readLines = async (dir, file) => { try { return linesOf(await readOwn(dir, file)); } catch (e) { if (e.code === 'ENOENT') return []; throw e; } };   // one that cannot be read is not empty: it would be written over
const seeLines = async (...a) => { try { return await readLines(...a); } catch { return []; } };   // only to look at

// What the person typed, taken from the app's own record of the conversation.
export const saidBy = (logLines) => logLines.map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter((e) => e && e.type === 'chat.msg' && e.who === 'you' && !e.generated).map((e) => String(e.text || ''));

async function reindex(dir) {
  let plans = []; try { plans = (await listOwn(dir, join(dir, 'plans'))).filter((f) => f.endsWith('.md')).sort(); } catch {}
  const have = []; for (const f of ['person.md', 'lessons.md']) if ((await seeLines(dir, join(dir, f))).length) have.push(f);
  await writeOwn(dir, join(dir, 'index.md'), ['# Memory', '', ...have.map((f) => `- [${f.replace('.md', '')}](${f})`), ...plans.map((f) => `- [plan ${f.replace('.md', '')}](plans/${f})`), ''].join('\n'));
}

// Saves and removals go one at a time. Two at once would each read the file, and the second to write would wipe out the first.
let turn = Promise.resolve();
const oneAtATime = (job) => { const next = turn.then(job, job); turn = next.catch(() => {}); return next; };
// Save one line. `said` is the list of things the person typed. Nothing is written unless every check passes.
export const save = (dir, what, said) => oneAtATime(() => save1(dir, what, said));
async function save1(dir, { about, plan, line, quote, replaces }, said) {
  if (!['person', 'lessons', 'plan'].includes(about)) return { ok: false, why: 'unknown file' };
  if (about === 'plan' && !safePlan(plan)) return { ok: false, why: 'no plan named' };
  const text = String(line || '').replace(/\s+/g, ' ').trim().replace(/^- /, '');
  if (!text) return { ok: false, why: 'empty line' };
  if (text.length > LINE_MAX) return { ok: false, why: `line longer than ${LINE_MAX} characters` };
  const q = norm(quote);
  if (q.length < 8) return { ok: false, why: 'no quote of what the person said' };
  if (!said.some((s) => norm(s).includes(q))) return { ok: false, why: 'the quote is not something the person typed' };
  const file = fileOf(dir, about, plan);
  let lines = await readLines(dir, file);
  if (lines.some((l) => norm(l) === norm(text))) return { ok: true, saved: false, why: 'already there' };
  let replaced = '';
  if (replaces && norm(replaces)) {
    const at = lines.findIndex((l) => norm(l) === norm(replaces) || norm(l).includes(norm(replaces)));
    if (at < 0) return { ok: false, why: 'the line to replace is not there' };
    replaced = lines[at]; lines = lines.filter((_, i) => i !== at);
  }
  lines.push(text);
  const out = textOf(lines);
  if (out.length > CAPS[about]) return { ok: false, why: 'full', cap: CAPS[about], size: out.length };
  let old = ''; try { old = await readOwn(dir, join(dir, 'proof.ndjson')); } catch (e) { if (e.code !== 'ENOENT') throw e; }
  await writeOwn(dir, file, out);
  // read it back: a save that cannot be seen on disk did not happen
  const back = await readLines(dir, file);
  if (!back.some((l) => l === text) || (replaced && back.some((l) => l === replaced))) return { ok: false, why: 'the file did not hold the change' };
  const proof = { t: Date.now(), about, ...(about === 'plan' ? { plan: safePlan(plan) } : {}), line: text, quote: String(quote).trim().slice(0, 400), ...(replaced ? { replaced } : {}) };
  await writeOwn(dir, join(dir, 'proof.ndjson'), old + JSON.stringify(proof) + '\n');
  await reindex(dir);
  return { ok: true, saved: true, ...(replaced ? { replaced } : {}), size: out.length, cap: CAPS[about] };
}

// Take one line out (the person asked to forget it, or the clean-up pass dropped it).
export const forget = (dir, what) => oneAtATime(() => forget1(dir, what));
async function forget1(dir, { about, plan, line }) {
  if (!['person', 'lessons', 'plan'].includes(about)) return { ok: false, why: 'unknown file' };
  const file = fileOf(dir, about, plan); const lines = await readLines(dir, file);
  const at = lines.findIndex((l) => norm(l) === norm(line)); if (at < 0) return { ok: false, why: 'not there' };
  await writeOwn(dir, file, textOf(lines.filter((_, i) => i !== at))); await reindex(dir);
  return { ok: true };
}

// What is read with every message. Empty when nothing has been saved, so a new person pays nothing.
export async function standing(dir) {
  const person = await seeLines(dir, join(dir, 'person.md')), lessons = await seeLines(dir, join(dir, 'lessons.md'));
  if (!person.length && !lessons.length) return '';
  return ['What you already know about this person, from earlier plans. Use it; do not read it back to them.',
    person.length ? `About them:\n${textOf(person).trim()}` : '', lessons.length ? `Corrections they made before. Do not repeat these mistakes:\n${textOf(lessons).trim()}` : ''].filter(Boolean).join('\n');
}

// What is read only when a step needs it.
// `own`: this plan's record, for when the person comes back to it. `others`: records of other plans, for "what you already have".
export async function records(dir, { plan, own, others }) {
  const out = [];
  if (own && safePlan(plan)) { const l = await seeLines(dir, fileOf(dir, 'plan', plan)); if (l.length) out.push(`What was settled in this plan before:\n${textOf(l).trim()}`); }
  if (others) {
    let files = []; try { files = (await listOwn(dir, join(dir, 'plans'))).filter((f) => f.endsWith('.md') && f !== `${safePlan(plan)}.md`).sort(); } catch {}
    let room = 2400; const parts = [];
    for (const f of files) { const l = await seeLines(dir, join(dir, 'plans', f)); if (!l.length) continue; const t = `From the earlier plan "${f.replace('.md', '')}":\n${textOf(l).trim()}`; if (t.length > room) break; room -= t.length; parts.push(t); }
    if (parts.length) out.push(`The person's earlier plans. Mention only what could be reused here:\n${parts.join('\n')}`);
  }
  return out.join('\n');
}

// Everything, for the person to read in settings.
export async function show(dir) {
  let plans = []; try { plans = (await listOwn(dir, join(dir, 'plans'))).filter((f) => f.endsWith('.md')).sort(); } catch {}
  const person = await seeLines(dir, join(dir, 'person.md')), lessons = await seeLines(dir, join(dir, 'lessons.md'));
  const size = (l) => textOf(l).length;
  return { ok: true, person, lessons, caps: CAPS, sizes: { person: size(person), lessons: size(lessons) }, plans: await Promise.all(plans.map(async (f) => ({ plan: f.replace('.md', ''), lines: await seeLines(dir, join(dir, 'plans', f)) }))) };
}

// Read-only check of a memory folder. Returns the list of problems; an empty list means it is sound.
export async function check(dir) {
  const problems = [];
  let proofs = []; try { proofs = (await readOwn(dir, join(dir, 'proof.ndjson'))).split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch { problems.push('proof.ndjson has a line that is not readable'); return null; } }).filter(Boolean); } catch {}
  let plans = []; try { plans = (await listOwn(dir, join(dir, 'plans'))).filter((f) => f.endsWith('.md')).sort(); } catch {}
  const files = [['person', '', join(dir, 'person.md')], ['lessons', '', join(dir, 'lessons.md')], ...plans.map((f) => ['plan', f.replace('.md', ''), join(dir, 'plans', f)])];
  const listed = [];
  for (const [about, plan, file] of files) {
    let raw = ''; try { raw = await readOwn(dir, file); } catch { continue; }
    const name = about === 'plan' ? `plans/${plan}.md` : `${about}.md`;
    if (raw.length > CAPS[about]) problems.push(`${name} is over its cap (${raw.length} of ${CAPS[about]} characters)`);
    for (const l of raw.split('\n')) if (l.trim() && !l.trim().startsWith('- ')) problems.push(`${name} has a line that is not a saved line: "${l.trim().slice(0, 50)}"`);
    const lines = linesOf(raw); const seen = new Set();
    for (const l of lines) {
      if (seen.has(norm(l))) problems.push(`${name} says the same thing twice: "${l.slice(0, 50)}"`); seen.add(norm(l));
      if (l.length > LINE_MAX) problems.push(`${name} has a line longer than ${LINE_MAX} characters`);
      if (!proofs.some((p) => p.about === about && (about !== 'plan' || p.plan === plan) && p.line === l)) problems.push(`${name} has a line with no record of the person saying it: "${l.slice(0, 50)}"`);
    }
    if (lines.length) listed.push(about === 'plan' ? `plans/${plan}.md` : `${about}.md`);
  }
  let index = ''; try { index = await readOwn(dir, join(dir, 'index.md')); } catch {}
  for (const f of listed) if (!index.includes(`(${f})`)) problems.push(`index.md does not list ${f}`);
  for (const m of index.matchAll(/\]\(([^)]+)\)/g)) if (!listed.includes(m[1])) problems.push(`index.md lists ${m[1]}, which is not there`);
  return problems;
}

if (process.argv[1] && process.argv[1].endsWith('memory.mjs') && process.argv[2] === 'check') {
  const dir = process.argv[3] || process.env.MEMORY_DIR; if (!dir) { console.log('Say which folder: node memory.mjs check <folder>'); process.exit(2); }
  const p = await check(dir); if (!p.length) { console.log('Memory is sound.'); process.exit(0); }
  for (const x of p) console.log(`- ${x}`); process.exit(1);
}
