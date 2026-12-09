import * as m from '../app/helper/memory.mjs';
import { mkdtemp, readFile, writeFile, appendFile } from 'node:fs/promises';
import { tmpdir } from 'node:os'; import { join } from 'node:path';
let pass = 0, fail = 0; const ok = (c, name) => { c ? pass++ : (fail++, console.log('FAIL', name)); };
const dir = await mkdtemp(join(tmpdir(), 'mem-'));
const said = ['I run a dog grooming shop in Leeds and I hate long answers', 'no, I said Tuesdays not Thursdays', 'we will not take card payments, too much hassle'];
let r = await m.save(dir, { about: 'person', line: 'Runs a dog grooming shop in Leeds', quote: 'I run a dog grooming shop in Leeds' }, said); ok(r.ok && r.saved, 'saves a line the person said');
r = await m.save(dir, { about: 'person', line: 'Is a millionaire', quote: 'I am a millionaire' }, said); ok(!r.ok && /not something the person typed/.test(r.why), 'refuses a quote the person never typed');
r = await m.save(dir, { about: 'person', line: 'Likes cats', quote: 'ok' }, said); ok(!r.ok, 'refuses a too-short quote');
r = await m.save(dir, { about: 'person', line: 'Runs a dog grooming shop in Leeds', quote: 'dog grooming shop' }, said); ok(r.ok && !r.saved, 'same line twice is not saved twice');
r = await m.save(dir, { about: 'lessons', line: 'Open on Thursdays', quote: 'I said Tuesdays not Thursdays' }, said);
r = await m.save(dir, { about: 'lessons', line: 'Open on Tuesdays, not Thursdays', quote: 'I said Tuesdays not Thursdays', replaces: 'Open on Thursdays' }, said); ok(r.ok && r.replaced === 'Open on Thursdays', 'a correction removes the older line');
ok(!(await readFile(join(dir, 'lessons.md'), 'utf8')).includes('Open on Thursdays\n'), 'old line is gone from the file');
r = await m.save(dir, { about: 'lessons', line: 'x', quote: 'I said Tuesdays not Thursdays', replaces: 'nothing like this' }, said); ok(!r.ok, 'replacing a line that is not there is refused');
r = await m.save(dir, { about: 'plan', plan: 'p1', line: 'Ruled out card payments: too much hassle', quote: 'we will not take card payments' }, said); ok(r.ok && r.saved, 'saves a plan decision');
r = await m.save(dir, { about: 'plan', plan: '../../etc', line: 'abc', quote: 'we will not take card payments' }, said); ok(r.ok && !(await readFile(join(dir, 'index.md'), 'utf8')).includes('..'), 'a plan name cannot leave the folder');
r = await m.save(dir, { about: 'person', line: 'y'.repeat(300), quote: 'I hate long answers' }, said); ok(!r.ok, 'refuses a line that is too long');
let full = null; for (let i = 0; i < 12 && !full; i++) { const x = await m.save(dir, { about: 'person', line: `Filler fact number ${i} ` + 'z'.repeat(180), quote: 'I hate long answers' }, said); if (!x.ok) full = x; }
ok(full && full.why === 'full', 'refuses once the file is at its cap'); ok((await readFile(join(dir, 'person.md'), 'utf8')).length <= m.CAPS.person, 'file never goes over its cap');
const st = await m.standing(dir); ok(st.includes('dog grooming') && st.includes('Tuesdays') && !st.includes('card payments'), 'standing text has person and lessons, not plan records');
ok((await m.records(dir, { plan: 'p1', own: true })).includes('card payments'), 'own record is read when asked');
ok(!(await m.records(dir, { plan: 'p1', own: false, others: true })).includes('card payments'), 'own record is not listed as another plan');
ok((await m.records(dir, { plan: 'p2', others: true })).includes('card payments'), 'other plans are read at the step that needs them');
ok((await m.records(dir, { plan: 'p2' })) === '', 'nothing is read when no step needs it');
ok((await m.standing(await mkdtemp(join(tmpdir(), 'mem-')))) === '', 'a new person pays nothing');
ok((await m.check(dir)).length === 0, 'a folder written only by save is sound');
await appendFile(join(dir, 'person.md'), '- Slipped in by hand\n'); let p = await m.check(dir); ok(p.some((x) => /no record of the person saying it/.test(x)), 'check catches a line nobody said');
await writeFile(join(dir, 'lessons.md'), '- a\n- a\nstray words\n' + '- ' + 'q'.repeat(1300) + '\n'); p = await m.check(dir);
ok(p.some((x) => /same thing twice/.test(x)) && p.some((x) => /over its cap/.test(x)) && p.some((x) => /not a saved line/.test(x)), 'check catches doubles, stray lines and an over-full file');
r = await m.forget(dir, { about: 'plan', plan: 'p1', line: 'Ruled out card payments: too much hassle' }); ok(r.ok && (await m.records(dir, { plan: 'p1', own: true })) === '', 'forget removes a line');
// several saves at the same moment (the AI often asks for two or three in one reply): every one must land
{ const d2 = await mkdtemp(join(tmpdir(), 'mem-')); const said2 = ['alpha beta gamma delta epsilon'];
  const rs = await Promise.all(Array.from({ length: 6 }, (_, i) => m.save(d2, { about: i % 2 ? 'person' : 'plan', plan: 'p9', line: `Fact number ${i}`, quote: 'alpha beta gamma' }, said2)));
  ok(rs.every((x) => x.ok && x.saved), 'six saves at the same moment are all kept');
  const all = (await readFile(join(d2, 'person.md'), 'utf8')) + (await readFile(join(d2, 'plans', 'p9.md'), 'utf8'));
  ok([0, 1, 2, 3, 4, 5].every((i) => all.includes(`Fact number ${i}`)) && (await m.check(d2)).length === 0, '...every line is in its file, each with its record, and the folder is sound'); }
const ev = [JSON.stringify({ type: 'chat.msg', who: 'you', text: 'hello there' }), JSON.stringify({ type: 'chat.msg', who: 'ai', text: 'the AI said this' }), 'garbage'];
ok(m.saidBy(ev).length === 1 && m.saidBy(ev)[0] === 'hello there', 'only the person\'s own messages count as said');
console.log(`${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
