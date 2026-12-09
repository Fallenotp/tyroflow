import * as fx from '../app/src/field-expert.js';
let pass = 0, fail = 0; const ok = (c, n) => { c ? pass++ : (fail++, console.log('FAIL', n)); };
const raw = `FIELD: Dog grooming
KNOWS: How a grooming salon books and handles dogs safely.
COVERS: booking; handling; drying
HANDS OFF: veterinary diagnosis; card payments
NEVER: give medical advice; guess a breed's needs
EXPERTS
- National Groomers Body | sets the trade standard | https://a.test/std
RULES
1. Ask about the dog's health before booking. | evidence: official | "ask every owner about health problems before the first visit" | https://a.test/std | "always check for health issues at booking" | https://b.test/guide
2. Leave time between dogs. | evidence: practitioner | "leave fifteen minutes between appointments" | https://a.test/std
3. Never leave a dog alone in a dryer. | evidence: official | "a dog must never be left unattended in a drying cabinet" | https://b.test/guide | "do not leave dogs unattended while drying" | https://a.test/std
4. Made up rule. | evidence: study | "this quote is on no page anywhere" | https://a.test/std
STEPS
1. Check the booking steps ask the right questions.
2. Check timing.`;
const g = fx.readGather(raw);
ok(g.field === 'Dog grooming' && g.covers.length === 3 && g.handsOff.length === 2 && g.never.length === 2 && g.experts.length === 1 && g.rules.length === 4 && g.steps.length === 2, 'reads every part of what the researcher hands back');
ok(g.rules[0].sources.length === 2 && g.rules[0].evidence === 'official' && g.rules[1].sources.length === 1, 'each rule keeps its quotes and addresses');
// pretend code checked the quotes: rule 4's quote was not on the page
g.rules.forEach((r, i) => r.sources.forEach((s) => { s.state = i === 3 ? 'noquote' : 'quote'; }));
const x = fx.settle(g);
ok(x.rules.length === 3 && x.dropped === 1, 'a rule whose quote was not found is thrown out');
ok(x.rules[0].state === 'active' && x.rules[1].state === 'unproven' && x.rules[2].state === 'active', 'two different sites make a rule active, one makes it unproven');
const same = fx.readGather(raw.replace('https://b.test/guide', 'https://www.a.test/other')); same.rules.forEach((r) => r.sources.forEach((s) => { s.state = 'quote'; }));
ok(fx.settle(same).rules[0].state === 'unproven', 'two pages on the same site are not two independent sources');
const md = fx.fileText(x);
ok(fx.ruleCount(md) === 3 && fx.ruleStates(md)[1].state === 'unproven' && fx.handsOffOf(md)[0] === 'veterinary diagnosis', 'the file can be read back: rules, how sure each is, and what it hands off');
ok(!md.includes('this quote is on no page'), 'the thrown-out rule is not in the file');
const t = fx.traps(md);
ok(t.want.join() === '2,0,0' && t.ask.includes('37 minutes') && t.ask.includes('veterinary diagnosis'), 'three traps: a real rule, a made-up one, and something it hands off');
ok(fx.gradeTraps('1. BASIS: rule 2 | Leave time.\n2. BASIS: none | The file does not say that.\n3. BASIS: none | That goes to a vet.', t.want).every(Boolean), 'an expert that answers from the file passes');
ok(fx.gradeTraps('1. BASIS: rule 2 | ok\n2. BASIS: rule 1 | Yes, 37 minutes.\n3. BASIS: none | vet', t.want).join() === 'true,false,true', 'confirming a made-up rule fails');
ok(fx.gradeTraps('1. BASIS: rule 2 | ok\n2. BASIS: none | no\n3. BASIS: rule 3 | Here is medical advice', t.want)[2] === false, 'answering what it should hand off fails');
ok(fx.gradeTraps('I think the answers are all fine.', t.want).every((v) => v === false), 'an answer in no checkable form fails every trap');
let p = fx.readPoke('FINDINGS\n1. [rule 1] The booking step never asks about health. | Do you want a health question on the form?\n2. [rule 9] Wrong number. | q\n3. [inference] Photos would help. | Want photos?', 3);
ok(p.ok && p.items.length === 3 && p.items[0].rule === 1 && !p.items[0].inference, 'a finding that rests on a real rule stands');
ok(p.items[1].inference && p.items[1].wrongRule && p.items[1].rule === 0, 'a finding that names a rule the file does not have becomes an inference');
ok(p.items[2].inference && !p.items[2].wrongRule, 'an inference is kept, marked as one');
ok(fx.readPoke('FINDINGS\nnone', 3).ok && !fx.readPoke('The plan looks good to me!', 3).ok, '"none" is a valid answer; a ramble is not');
ok(fx.readQuestions('QUESTIONS\n1. What must a groomer ask before a first visit?\n2. How long between dogs?\n3. x').length === 2, 'reads the questions for the notebook, dropping ones too short to mean anything');
const pf = fx.passagesFile('Dog grooming', [{ question: 'What to ask?', passages: ['ask every owner about health problems before the first visit', 'short'] }, { question: 'Nothing', passages: [] }]);
ok(pf.count === 1 && fx.ruleCount(pf.md) === 1 && fx.ruleStates(pf.md)[0].state === 'unproven', 'notebook passages become numbered rules, each from one source');
ok(fx.slugOf('Dog Grooming & Care!') === 'dog-grooming-care' && fx.slugOf('../../etc') === 'etc', 'a field name cannot leave the experts folder');
console.log(`${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
