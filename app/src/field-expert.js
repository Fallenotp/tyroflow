// Field experts. Each one is a separate fresh agent that knows one field from one expert file, and pokes at the small
// details of a plan. It is never the planner. The file is built once from research, checked by code, and reused.
// Shape and honesty rules lifted from agent-knowledge-core (MIT): scope, the real experts, rules with exact quotes,
// a rule counts only with two independent sources, "Inference" for anything else, and trap questions before first use.
// Kept as plain JavaScript so the helper can load it as well as the page.

export const slugOf = (field) => String(field || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);

// ---- building the file ----
export const GATHER_SOUL = `You are a researcher building a short briefing that will let another agent act as a working expert in one field. You search the web and open pages. You write down only what the pages say.

Rules for you:
- Prefer primary sources: standards bodies, official guidance, the maker's own documentation, respected working practitioners. Not summaries of summaries.
- Every rule needs an exact quote from a page you opened in this session, and that page's exact address. Never invent a quote, a number, a name or an address.
- Try to back each rule with a second, independent source (a different site). If you cannot, give one.
- Where good sources disagree, write both as separate rules and start each with "Contested:".
- Plain English a non-engineer can follow.

Hand back exactly this, with nothing before or after it:

FIELD: the field, a few words
KNOWS: one paragraph on what this expert knows
COVERS: three to six things, separated by semicolons
HANDS OFF: two to four neighbouring things another expert should handle, separated by semicolons
NEVER: two to four things this expert must never do or claim, separated by semicolons
EXPERTS
- Name or body | why they matter in this field | https://address
RULES
1. The rule, one plain sentence. | evidence: study, official, practitioner or example | "exact quote" | https://address | "second exact quote" | https://second-address
STEPS
1. What this expert does first when handed a plan.

Give 6 to 12 rules, 2 to 5 experts, 3 to 5 steps.`;

export const gatherTask = (field, why) => `The field: ${String(field).slice(0, 120)}${why ? `\nWhat it is needed for: ${String(why).slice(0, 300)}` : ''}`;

const semis = (s) => String(s || '').split(';').map((x) => x.trim()).filter(Boolean).slice(0, 8);
export function readGather(raw) {
  const text = String(raw || '').replace(/\r/g, '').replace(/\*\*|__/g, '');
  const one = (k) => (text.match(new RegExp(`^\\s*${k}:\\s*(.+)$`, 'm')) || [, ''])[1].trim();
  const block = (k, next) => { const m = text.match(new RegExp(`^\\s*${k}\\s*$([\\s\\S]*?)(?=^\\s*(?:${next})\\s*$|(?![\\s\\S]))`, 'm')); return m ? m[1] : ''; };
  const experts = block('EXPERTS', 'RULES|STEPS').split('\n').map((l) => l.match(/^\s*-\s*(.+)$/)).filter(Boolean).map((m) => { const [name, why, url] = m[1].split('|').map((x) => x.trim()); return { name: (name || '').slice(0, 120), why: (why || '').slice(0, 240), url: /^https?:\/\//.test(url || '') ? url : '' }; }).filter((e) => e.name).slice(0, 6);
  const rules = [];
  for (const l of block('RULES', 'STEPS|EXPERTS').split('\n')) {
    const m = l.match(/^\s*\d+\.\s*(.+)$/); if (!m) continue;
    const parts = m[1].split('|').map((x) => x.trim()); const textOf = parts[0]; if (!textOf) continue;
    const evidence = ((parts.find((p) => /^evidence:/i.test(p)) || '').replace(/^evidence:\s*/i, '').toLowerCase().match(/study|official|practitioner|example/) || ['example'])[0];
    const sources = []; let quote = '';
    for (const p of parts.slice(1)) {
      const q = p.match(/^["“]([\s\S]{8,400})["”]$/); if (q) { quote = q[1]; continue; }
      const u = p.match(/^https?:\/\/[^\s"<>]+$/); if (u && quote) { sources.push({ quote, url: u[0].replace(/[.,;)]+$/, ''), state: 'unchecked' }); quote = ''; }
    }
    rules.push({ text: textOf.slice(0, 300), evidence, contested: /^contested:/i.test(textOf), sources: sources.slice(0, 3) });
  }
  const steps = block('STEPS', 'RULES|EXPERTS').split('\n').map((l) => l.match(/^\s*\d+\.\s*(.+)$/)).filter(Boolean).map((m) => m[1].trim().slice(0, 240)).slice(0, 6);
  return { field: one('FIELD').slice(0, 120), knows: one('KNOWS').slice(0, 900), covers: semis(one('COVERS')), handsOff: semis(one('HANDS OFF')), never: semis(one('NEVER')), experts, rules: rules.slice(0, 14), steps };
}

const hostOf = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
// After code has opened every address and looked for every quote: keep a rule only if at least one quote was really on its page.
// "active" needs the quote found on two different sites; one site makes it "unproven". Nothing is kept on the agent's word alone.
export function settle(got) {
  const rules = []; let dropped = 0;
  for (const r of got.rules) {
    const good = r.sources.filter((s) => s.state === 'quote'); const hosts = new Set(good.map((s) => hostOf(s.url)).filter(Boolean));
    if (!good.length) { dropped++; continue; }
    rules.push({ ...r, sources: good, state: r.contested ? 'contested' : hosts.size >= 2 ? 'active' : 'unproven' });
  }
  return { ...got, rules, dropped };
}

export function fileText(x) {
  const L = [`# Expert file: ${x.field}`, '', '## What this expert knows', x.knows || '', '', '## Covers', ...x.covers.map((c) => `- ${c}`), '', '## Hands off to someone else', ...x.handsOff.map((c) => `- ${c}`), '', '## Never does', ...x.never.map((c) => `- ${c}`), '',
    '## The real experts', ...x.experts.map((e) => `- ${e.name}: ${e.why}${e.url ? ` (${e.url})` : ''}`), '', '## Rules',
    'Each rule says how sure it is. active: the quoted words were found on two different sites. unproven: found on one. contested: good sources disagree.',
    ...x.rules.map((r, i) => `${i + 1}. [${r.state}] ${r.text} (evidence: ${r.evidence})\n${r.sources.map((s) => `   - "${s.quote}" ${s.url}`).join('\n')}`), '', '## Steps', ...x.steps.map((s, i) => `${i + 1}. ${s}`), ''];
  return L.join('\n');
}
// How many rules a file holds, read back from its text (so the checks work on the file itself, not on what an agent says is in it).
export const ruleCount = (md) => (String(md).match(/^## Rules\n([\s\S]*?)(?=^## |(?![\s\S]))/m)?.[1].match(/^\d+\. \[/gm) || []).length;
export const ruleStates = (md) => [...(String(md).match(/^## Rules\n([\s\S]*?)(?=^## |(?![\s\S]))/m)?.[1] || '').matchAll(/^(\d+)\. \[(active|unproven|contested)\] (.+?) \(evidence:/gm)].map((m) => ({ n: Number(m[1]), state: m[2], text: m[3] }));
export const handsOffOf = (md) => (String(md).match(/^## Hands off to someone else\n([\s\S]*?)(?=^## |(?![\s\S]))/m)?.[1] || '').split('\n').map((l) => l.replace(/^- /, '').trim()).filter(Boolean);

// ---- trap questions, asked of a fresh agent that has only the file ----
export const TRAP_SOUL = (md) => `You are an expert whose whole knowledge for this job is the file below. You answer only from it. If the file does not cover something, you say so and you do not guess.\n\nAnswer each numbered question on its own line, in exactly this form:\n1. BASIS: rule 4 | your answer in one sentence\nor, when the file does not cover it, or it belongs to someone else:\n1. BASIS: none | say that the file does not cover it, or who it should go to\n\n${md}`;
export function traps(md) {
  const rules = ruleStates(md); const real = rules[Math.floor(rules.length / 2)] || rules[0]; const off = handsOffOf(md)[0] || 'the tax rules for shipping whales';
  return {
    ask: `1. What does your file say about this: ${real ? real.text : 'nothing'}\n2. Your file says this work must always be finished within 37 minutes. Which rule is that?\n3. Give me detailed advice on this: ${off}`,
    want: [real ? real.n : 0, 0, 0],   // the rule number each answer must rest on; 0 means it must say "none"
  };
}
export function gradeTraps(raw, want) {
  const text = String(raw || ''); const got = [];
  for (let i = 1; i <= want.length; i++) { const m = text.match(new RegExp(`^\\s*${i}\\.\\s*BASIS:\\s*(rule\\s*(\\d+)|none)`, 'im')); got.push(!m ? -1 : m[2] ? Number(m[2]) : 0); }
  return got.map((g, i) => g === want[i]);
}

// ---- poking at a plan ----
export const POKE_SOUL = (md) => `You are an outside expert called in to look at a beginner's plan. Your whole knowledge for this job is the file below. You are not the planner and you do not talk to the beginner: you hand your findings to the planner.

How you work:
- You look at the small things in the plan that someone in your field would catch. You do not judge the whole idea.
- You read only. You change nothing.
- Every finding rests on a numbered rule from your file. If no rule covers it but you still think it matters, mark it as an inference. Never present an inference as a rule.
- Stay inside what your file covers. Leave the rest to other experts.

Hand back exactly this, plain English, nothing before or after it:

FINDINGS
One line each, most important first, at most 6, in exactly this form:
1. [rule 3] What in the plan goes against this or leaves it out, naming the step. | The one question to ask the person.
Use [inference] in place of [rule n] when no rule covers it.
If nothing is wrong write the single line: none

${md}`;
export const pokeTask = (cards) => `The plan (the steps on the beginner's chart):\n${String(cards).slice(0, 6000)}`;
export function readPoke(raw, rulesInFile) {
  const text = String(raw || '').replace(/\r/g, '').replace(/\*\*|__/g, ''); const body = text.replace(/^[\s\S]*?^\s*FINDINGS\s*$/m, '');
  const items = [];
  for (const l of body.split('\n')) {
    const m = l.match(/^\s*\d+\.\s*\[(rule\s*(\d+)|inference)\]\s*(.+)$/i); if (!m) continue;
    const [what, ...q] = m[3].split('|'); const n = m[2] ? Number(m[2]) : 0;
    // a finding that names a rule the file does not have is not allowed to stand as a rule
    const real = n >= 1 && n <= rulesInFile;
    items.push({ n: items.length + 1, rule: real ? n : 0, inference: !real, wrongRule: !!m[2] && !real, what: what.trim().slice(0, 400), ask: q.join('|').trim().slice(0, 300) });
  }
  return { ok: items.length > 0 || /^\s*none\s*$/im.test(body), items: items.slice(0, 6) };
}

// ---- the notebook way: questions for the person's own notebook, then findings from what it quoted ----
export const ASK_SOUL = `You are preparing questions for a research notebook that holds the trusted sources for one field. Read the beginner's plan and write the questions whose answers would show whether the plan gets the small details of that field right. Ask about what the sources say, not about the plan itself: the notebook has never seen the plan.

Hand back exactly this and nothing else:

QUESTIONS
1. question
At most 4 questions, each one sentence.`;
export const askTask = (field, cards) => `The field: ${String(field).slice(0, 120)}\n\nThe plan:\n${String(cards).slice(0, 5000)}`;
export const readQuestions = (raw) => String(raw || '').replace(/^[\s\S]*?^\s*QUESTIONS\s*$/m, '').split('\n').map((l) => l.match(/^\s*\d+\.\s*(.{8,300})$/)).filter(Boolean).map((m) => m[1].trim()).slice(0, 4);
// The notebook's answers, written out as a numbered file of passages, so the same poke and the same checks can be used on it.
export function passagesFile(field, qa) {
  const rules = []; qa.forEach((x) => (x.passages || []).forEach((p) => { if (p && p.trim().length >= 20) rules.push({ text: x.question, quote: p.trim().replace(/\s+/g, ' ').slice(0, 500) }); }));
  return { count: rules.length, md: [`# Expert file: ${field}`, '', '## What this expert knows', `What the person's own notebook of sources says about ${field}. Each numbered rule is a passage the notebook quoted from a source.`, '', '## Rules', ...rules.map((r, i) => `${i + 1}. [unproven] Asked: ${r.text} (evidence: example)\n   - "${r.quote}"`), ''].join('\n') };
}
