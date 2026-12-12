// Writes docs/planning-path.md from the app's own lists: every step of the planning path, where each Spec Kit command sits,
// and what the AI is handed at each point. Plain code; run after the path changes.
import { readFileSync, writeFileSync } from 'node:fs';
import tsc from 'typescript';
const ts = readFileSync('src/planning.ts', 'utf8').replace('./reviewer.js', new URL('../src/reviewer.js', import.meta.url).href);
const mod = await import('data:text/javascript;base64,' + Buffer.from(tsc.transpileModule(ts, { compilerOptions: { module: 'ESNext', target: 'ES2022' } }).outputText).toString('base64'));
const { STEPS, CHECKS, KIT_PATH, KIT_BUILD, EXPERT_AT } = mod;
const kit = await import(new URL('../src/speckit.js', import.meta.url));
const words = (t) => Math.round(t.length / 4 / 100) * 100;   // rough size in tokens, to the nearest hundred
const out = ['# The planning path, step by step', '',
  'This is every step a plan goes through in Tyroflow, in order, with what the AI is handed at each one. It is written out from the app\'s own lists.', '',
  '## What the AI reads', '',
  'The AI does not read files from a folder while it talks to you. Each time you send a message, the app builds one bundle in code and hands it over. Nothing else is loaded.', '',
  '| Piece | When it is sent | What it is |', '|---|---|---|',
  '| The rules | Every message | A short fixed text: speak plain English, how to change the chart, how to write a proof line. |',
  '| The plan so far | Every message | One short line for each step on the chart, plus the full record of the one step or line you are pointing at. |',
  '| The step line | Every message | One or two sentences saying which planning step you are on and what to do at it. |',
  '| AI work estimate | At the cost checkpoint | Code estimates from the steps drawn so far and earlier AI use when recorded. The person sees it in plain words. |',
  '| Field expert offer | When the plan names a field with no saved expert | Code spots the field. The expert runs only if the person accepts. |',
  '| A Spec Kit command | Only on the turns where one is due | That command\'s instructions as Spec Kit wrote them, the template it fills in, and the Spec Kit documents it builds on. |',
  '| The "how" skill | Only when you ask for a step to be explained | Lauren Tan\'s skill, in full. |',
  '| Expert findings | Only when Call an expert is on, at the steps it covers | What the separate expert agent found, with its sources. |',
  '| Your own skills and notes file | Only if you switch that on in Settings | Whatever your AI tool normally loads. Off to start, to keep the cost down. |', '',
  'A Spec Kit command adds roughly this much to a message while it is due:', '',
  ...KIT_PATH.map((k) => `- ${k.name} (${k.id}): about ${words(kit.KIT[k.id]) + (k.template ? words(kit.KIT_TEMPLATES[k.template]) : 0)} tokens`), '',
  '## The steps', ''];
let stage = '';
for (const s of STEPS) {
  if (s.stage !== stage) { stage = s.stage; out.push(`### ${stage}`, ''); }
  KIT_PATH.filter((k) => k.at === s.n && k.first).forEach((k) => out.push(`- **Spec Kit: ${k.name}** (${k.id}), before the step starts. ${k.what} It is kept as ${k.file}.`));
  out.push(`${s.n}. **${s.name}.** ${s.what}${s.light ? ' Left out on the short path.' : ''}${EXPERT_AT.includes(s.n) ? ' An expert can be called in here.' : ''}`);
  CHECKS.filter((c) => c.at === s.n).forEach((c) => out.push(`   - Extra check you can switch on: ${c.name}. ${c.what}`));
  KIT_PATH.filter((k) => k.at === s.n && !k.first).forEach((k) => out.push(`   - **Spec Kit: ${k.name}** (${k.id}), as the step closes. ${k.what} It is kept as ${k.file}. The path does not move on until it exists.`));
}
out.push('', '### After planning: the building agent', '', 'Tyroflow stops when the plan is handed over. These two Spec Kit commands are written into the plan for the agent that builds it.', '',
  ...KIT_BUILD.map((k, i) => `${i + 1}. **${k.name}** (${k.id}). ${k.what}`), '');
writeFileSync('../docs/planning-path.md', out.join('\n'));
console.log('wrote docs/planning-path.md');
