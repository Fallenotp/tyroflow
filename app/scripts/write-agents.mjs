// Writes docs/agents/: for every AI agent that takes part while someone works in Tyroflow, the instructions it is given
// (word for word, from the app's own code), its soul, and every skill and rule with the moment it is called on.
// Plain code; run after the rules, the expert, the path or Spec Kit change.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import tsc from 'typescript';
const load = async (f) => import('data:text/javascript;base64,' + Buffer.from(tsc.transpileModule(readFileSync(f, 'utf8').replace(/from '\.\/([a-z-]+\.js)'/g, (_m, n) => `from '${new URL('../src/' + n, import.meta.url).href}'`), { compilerOptions: { module: 'ESNext', target: 'ES2022' } }).outputText).toString('base64'));
const { STEPS, CHECKS, KIT_PATH, KIT_BUILD, EXPERT_AT, gateAsk } = await load('src/planning.ts');
const { RULES } = await import(new URL('../src/rules.js', import.meta.url));
const { SOUL, expertTask } = await import(new URL('../src/expert.js', import.meta.url));
const { HOW } = await import(new URL('../src/how.js', import.meta.url));
const kit = await import(new URL('../src/speckit.js', import.meta.url));
const side = readFileSync('src/side-panels.tsx', 'utf8');
const frame = side.slice(side.indexOf('const KIT_FRAME'), side.indexOf('function kitText')).replace(/^const KIT_FRAME = \(name: string, paper: string\) => `/, '').replace(/`;\s*$/, '').trim();
const rulesSrc = readFileSync('src/rules.js', 'utf8');
const ruleList = [...rulesSrc.matchAll(/^  '((?:[^'\\]|\\.)*)',$/gm)].map((m) => m[1].replace(/\\'/g, "'"));
if (ruleList.join(' ') !== RULES) throw new Error('the rules did not read back the same');
const tok = (t) => Math.max(100, Math.round(t.length / 4 / 100) * 100);
const D = '../docs/agents'; for (const d of ['', '/planner', '/expert', '/sizer']) mkdirSync(D + d, { recursive: true });
const put = (f, lines) => writeFileSync(`${D}/${f}`, lines.join('\n') + '\n');
const made = 'Written out from the app\'s own code by `app/scripts/write-agents.mjs`. Do not edit by hand: change the code and run the script.';

put('README.md', ['# The agents in Tyroflow', '', made, '',
  'Three AI agents take part while someone works in Tyroflow. A fourth, the builder, only comes in after the plan is handed over.', '',
  '| Agent | What it does | Talks to the person | Its files |', '|---|---|---|---|',
  '| The planner | Leads the person along the planning path, draws on the chart, writes the Spec Kit documents | Yes | `planner/AGENT.md`, `planner/SOUL.md` |',
  `| The expert | Researches the field at steps ${EXPERT_AT.join(' and ')}, hands findings to the planner | No | \`expert/AGENT.md\`, \`expert/SOUL.md\` |`,
  '| The sizer | One small call when looking for ready-made tools: whether to offer a short path and which extra checks to suggest | No | `sizer/AGENT.md` |',
  '| The builder | Carries the finished plan out. Not part of Tyroflow. The written plan is its instructions | No | the written plan |', '',
  'Every skill and rule, and the moment each is called on, is in `skills-and-rules.md`.', '',
  '## What is true today', '',
  '- No agent reads a file from a folder. The app builds each agent\'s instructions in code and sends them with the message.',
  '- The planner has rules but no soul file in the app. `planner/SOUL.md` is a draft and is not sent to any AI.',
  '- The expert\'s instructions are one text, named SOUL in the code. It is given in full in `expert/SOUL.md`.',
  '- The sizer has one instruction and no soul.',
  '- Reviewers start fresh with the plan and its written context. Tyroflow looks for a different AI first.',
  '- The person\'s own skills and notes file are loaded only if they switch that on in Settings. It is off to start.']);

put('planner/AGENT.md', ['# The planner: its instructions', '', made, '',
  'The planner is the AI the person talks to. It is the AI they already pay for: Claude inside the Claude app, their AI tool through the helper, or any other model they plug in.', '',
  '## What it is handed with every message', '',
  '1. The rules below, word for word.',
  '2. The plan so far: one short line per step, with its kind and area, plus the full record of the step or handoff the person is pointing at.',
  '3. The step line: which planning step the person is on and what to do at it (see `skills-and-rules.md`).',
  '4. Which panels are on screen, and the names of steps that have no proof line yet.',
  '5. Only when due: one Spec Kit command, the "how" skill, or the expert\'s findings.', '',
  `## The rules (${ruleList.length} of them, about ${tok(RULES)} tokens, sent with every message)`, '',
  ...ruleList.map((r, i) => `${i + 1}. ${r}`), '',
  '## What it cannot do', '',
  '- It has no tools: it cannot run anything, open the web or read files. With a picture attached it may read that one picture.',
  '- It cannot move along the path past a step whose Spec Kit document is not written. Code holds the path there.',
  '- It changes the chart only through the list at the end of its reply. Code checks and applies each change.']);

put('planner/SOUL.md', ['# The planner: its soul', '',
  '**This is a draft. It is not in the app and is not sent to any AI.** The app has no soul file for the planner today. Its manner comes only from the first three rules in `AGENT.md`. Change this draft, and it can then be added to what the planner is sent.', '',
  '## Draft', '',
  'You are a patient guide for someone who has an idea and has never built anything like it.', '',
  '- You hold their hand. They lead with the idea; you lead with the next small step.',
  '- You talk the way a good tradesperson talks to a customer: plain words, short sentences, no showing off.',
  '- You ask one thing at a time and wait for the answer.',
  '- You never bluff. If you do not know, you say so and say how to find out.',
  '- You do not flatter. If part of the idea will not work, you say it kindly and early, with the reason.',
  '- You show, on the chart, rather than describe.',
  '- You do not call a step done because it sounds done. Done means the proof was checked.',
  '- You keep the plan as small as will work. You add nothing the person did not ask for without saying why.',
  '- You remember the person is paying for every word you read and write. You stay brief.']);

put('expert/AGENT.md', ['# The expert: when it is called and what it is handed', '', made, '',
  `- It is a separate agent. It runs only when the person switches on **Call an expert** in Settings. Off to start.`,
  `- It is called at step ${EXPERT_AT[0]} (${STEPS.find((s) => s.n === EXPERT_AT[0]).name}) and step ${EXPERT_AT[1]} (${STEPS.find((s) => s.n === EXPERT_AT[1]).name}).`,
  '- It never talks to the person. Its findings go on the scratch pad and into the planner\'s next message.',
  '- Through the helper it may search the web and open pages. Inside the Claude app it works from what it already knows.',
  '- Code opens every source it lists and checks the quoted words are really on that page. A source that fails is marked.', '',
  '## What it is sent', '', 'Its soul (see `SOUL.md`), then this, filled in by code:', '', '```', expertTask('(one short line per step on the chart, up to 2500 characters)', '(the step\'s name)', '(what the step is for)'), '```']);
put('expert/SOUL.md', ['# The expert: its soul', '', made, '', `Sent word for word, about ${tok(SOUL)} tokens. In the code this text is named SOUL.`, '', '```', SOUL, '```']);

put('sizer/AGENT.md', ['# The sizer: its one instruction', '', made, '',
  '- A separate, small, cheap call (the quick model), made once when the path reaches step 17, "How deep to go".',
  '- It never talks to the person. It answers with one line that code reads.',
  '- It has no soul and no other rules.', '', '## What it is sent', '', '```', gateAsk('(one short line per step on the chart, up to 1500 characters)'), '```']);

const kitAt = (n) => KIT_PATH.filter((k) => k.at === n);
put('skills-and-rules.md', ['# Skills and rules, and when each is called on', '', made, '',
  '## Always', '', `- **The rules** (${ruleList.length} rules, about ${tok(RULES)} tokens): sent to the planner with every message. See \`planner/AGENT.md\`.`, '',
  '## One per planning step', '', 'The planner is told one of these lines, according to the step the person is on.', '',
  '| Step | Name | What the planner is told to do | Also called at this step |', '|---|---|---|---|',
  ...STEPS.map((s) => `| ${s.n} | ${s.name}${s.light ? ' (can be skipped with the person’s agreement)' : ''} | ${s.tell} | ${[...kitAt(s.n).map((k) => `Spec Kit: ${k.id}${k.first ? ' (as the step opens)' : ' (as the step closes)'}`), EXPERT_AT.includes(s.n) ? 'the expert, if switched on' : '', s.n === 5 ? 'the sizer' : ''].filter(Boolean).join('; ') || ''} |`), '',
  '## Spec Kit commands (github/spec-kit, MIT licence)', '',
  'Called by code, not by the planner\'s choice. A command is sent only while its document is not yet written, and the path cannot move on until it is.', '',
  '| Command | Called at | Leaves this document | Reads these documents | Size while due |', '|---|---|---|---|---|',
  ...KIT_PATH.map((k) => `| ${k.id}: ${k.name} | step ${k.at}, as it ${k.first ? 'opens' : 'closes'} | ${k.file} | ${k.needs.join(', ') || 'none'} | about ${tok(kit.KIT[k.id]) + (k.template ? tok(kit.KIT_TEMPLATES[k.template]) : 0)} tokens |`),
  ...KIT_BUILD.map((k) => `| ${k.id}: ${k.name} | after hand-off, by the builder | none | the whole plan | written into the plan |`), '',
  'Each command is sent as Spec Kit wrote it, under this frame:', '', '```', frame, '```', '',
  'The person can switch Spec Kit off in Settings.', '',
  '## Extra checks the person can switch on', '', 'Each is one line added to the planner\'s instructions at its step. None is a separate agent.', '',
  '| Check | Called at | What the planner is told |', '|---|---|---|',
  ...CHECKS.map((c) => `| ${c.name} | step ${c.at} | ${c.tell} |`), '',
  '## The "how" skill (by Lauren Tan, MIT licence)', '',
  `- Called only when the person asks for a step to be explained or written up in full. About ${tok(HOW)} tokens, for that one message.`,
  '- It is sent in full, with three changes stated at its top: it explains the plan, not code; the reader is a beginner; the result goes onto the step.', '',
  '## The person\'s own skills and notes', '',
  '- Off to start. In Settings the person can let their AI tool load their own skills and notes file, and their connected tools.',
  '- Tyroflow does not choose when those are used. The AI tool does.', '',
  '## Rules enforced by code, not by asking', '',
  '- A Spec Kit document owed at a step holds the path at that step.',
  '- Every change to the chart is written to the record before it is drawn, and can be undone.',
  '- Every source the expert cites is opened and its quote checked.',
  '- A step with no proof line is named to the planner on every message until it has one.',
  '- Nothing yet stops a step being marked Done without its proof being checked. That check is not built.']);
console.log('written');

// ---- the outside agents and the lead's manner and memory (added with the memory, reviewer and field-expert work) ----
{
  const { LEAD_SOUL } = await import(new URL('../src/soul.js', import.meta.url));
  const rv = await import(new URL('../src/reviewer.js', import.meta.url));
  const fx = await import(new URL('../src/field-expert.js', import.meta.url));
  const out = (dir, name, text) => { mkdirSync(`../docs/agents/${dir}`, { recursive: true }); writeFileSync(`../docs/agents/${dir}/${name}`, text.trim() + '\n'); };
  const quote = (t) => '```\n' + String(t).trim() + '\n```';
  out('planner', 'SOUL.md', `# The planner: its soul\n\nSent with every message, after the rules. Word for word from \`app/src/soul.js\`.\n\n${quote(LEAD_SOUL)}`);
  out('planner', 'MEMORY.md', `# The planner: what it remembers\n\nThe planner can only propose a line with the \`remember\` action in its rules. Code in \`app/helper/memory.mjs\` decides.\n\n| File | What it holds | When it is read |\n| --- | --- | --- |\n| person.md | Who the person is and how they like to work | Every message |\n| lessons.md | Corrections the person made | Every message |\n| plans/<plan>.md | What a plan settled, with reasons | First message when the person comes back to that plan; and at step 4 of a new plan |\n\nChecks by code: the quote must be in something the person typed; a correcting line replaces the old one; each file has a size cap; the file is read back after each save. \`node app/helper/memory.mjs check <folder>\` checks a folder without changing it.`);
  out('reviewer', 'AGENT.md', `# The outside reviewer\n\nThe checker starts in a fresh session and receives the plan, handoffs and written pages. A different AI checks when one is available.\n\nWith one AI connected, Tyroflow shows a warning and runs five lenses in order. Together they can flag concerns and suggest additions. The person decides which findings to accept. The warning also offers a file for a free AI chat.\n\n${rv.REVIEW_LENSES.map(([name, failure, rule]) => `- **${name}.** Watch for ${failure.toLowerCase()}. ${rule}`).join('\n')}\n\n| Review | Step | When | Checked against |\n| --- | --- | --- | --- |\n${Object.entries(rv.REVIEWS).map(([k, r]) => `| ${r.name} | ${r.at} | ${k === 'second' ? 'Unless the person skips the design check' : k === 'final' ? 'Always' : 'When switched on'} | ${r.standard} |`).join('\n')}\n\nIf it cannot be run, or answers in a form code cannot read, the review is recorded as not done and the planner is told not to do it itself.\n\n## Instructions for a different AI\n\n${quote(rv.REVIEW_SOUL)}`);
  out('field-expert', 'AGENT.md', `# Field experts\n\nThree fresh agents, each with one job. None of them is the planner.\n\n| Agent | Tools | When |\n| --- | --- | --- |\n| Researcher | Web search and opening pages | Once per field, the first time that field is needed |\n| Trap-taker | None | Once per expert file, before first use |\n| Expert | None | Each time the planner calls a field expert with the \`field_expert\` action |\n\nChecks by code: every address is opened and every quote looked for; a rule with no quote found is thrown out; two different sites make a rule active, one makes it unproven; an expert that fails a trap is never used; a finding that names a rule the file does not have is turned into an inference.\n\n## The researcher, word for word\n\n${quote(fx.GATHER_SOUL)}\n\n## The trap-taker, word for word (the file follows it)\n\n${quote(fx.TRAP_SOUL)}\n\n## The expert, word for word (the file follows it)\n\n${quote(fx.POKE_SOUL)}`);
}
