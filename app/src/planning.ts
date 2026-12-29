import { REVIEWS, reviewKindsAt } from './reviewer.js';
// The planning path. Five words the person sees (Understand, Find, Design, Plan, Check) over the nineteen steps the AI
// walks through with them. Only the step the person is on is told to the AI each turn, in a line or two, so the path
// costs a few dozen words per message instead of the whole method every time.
export type Stage = 'Understand' | 'Find' | 'Design' | 'Plan' | 'Check';
// name and what: shown to the person. tell: what the AI is asked to do at that step. light: left out on the short path.
export type Step = { n: number; stage: Stage; name: string; what: string; tell: string; light?: boolean };
export const STEPS: Step[] = [
  { n: 1, stage: 'Understand', name: 'Say your idea', what: 'You say what you want to make, in your own words.', tell: 'Listen to the idea and say it back in your own words, in one or two plain sentences, then ask exactly "Is that right?" and wait. Put it on the chart as the first step. Once they agree: if it is already clear who it is for and what done looks like, go to step 3; if it is vague, go to step 2.' },
  { n: 2, stage: 'Understand', name: 'Interview', what: 'The AI asks easy questions to draw the idea out.', tell: 'The idea is still vague. Ask open, easy questions, one at a time: who it is for, what problem it solves, what done looks like. Stop when you could explain the idea to a stranger.' },
  { n: 3, stage: 'Understand', name: 'Hard questions', what: 'The AI presses on anything still fuzzy until it is clear.', tell: 'Press on what is still unclear or contradicts itself, one pointed question at a time. Name each assumption you are making and ask if it is right. Stop when nothing important is left to guess. Then say the whole idea back in your own words, not theirs, in one or two plain sentences that include what they are really trying to achieve under the features they asked for. End with exactly "Is that right?" and wait for the answer.' },
  { n: 4, stage: 'Find', name: 'What you already have', what: 'Look through your own files and past work for anything usable.', tell: 'Ask what the person already has that could be used: files, past projects, accounts, tools. If a folder was given, go by what is in it. List what is usable.' },
  { n: 5, stage: 'Find', name: 'What already exists', what: 'Look for ready-made tools or projects that do this.', tell: 'Look for ready-made tools, services or open projects that already do all or part of this. Name the best few with one line each on fit. Say plainly if one of them does the whole job.' },
  { n: 6, stage: 'Find', name: 'Borrow parts', what: 'If nothing does the whole job, find the useful part of other projects.', tell: 'Only if nothing found does the whole job: for each promising project, say in one sentence what its core does, which one to three parts could be reused, and give a verdict: reuse, adapt or skip.', light: true },
  { n: 7, stage: 'Find', name: 'Prove the pieces fit', what: 'Check the chosen pieces really work together before building on them.', tell: 'For the pieces chosen so far, say what each one hands to the next and whether that really fits. Flag any pair that has not been shown to work together and say the smallest test that would prove it.' },
  { n: 8, stage: 'Design', name: 'Draw the design', what: 'The AI lays out how the whole thing works, step by step, on the chart.', tell: 'Lay the design out on the chart: each part as a step, each handoff as a line saying what is passed along. Keep it as simple as will work. Before drawing, settle these, one line each on the short path and more on a big project: for each part, can code that already exists do it, then a plain script, and only then an AI (use an AI only where nothing else will do); which parts overlap and can be merged or dropped; what is the simplest version that still does the job; and is each part worth what it costs to build and keep running.' },
  { n: 9, stage: 'Design', name: 'Extra looks', what: 'Optional extra checks on the design. You choose which.', tell: 'Run each extra check that is switched on (listed below) against the design, one at a time, and say what each one changes. If none are on, say so in one line and move on.', light: true },
  { n: 10, stage: 'Design', name: 'Head off design mistakes', what: 'Think through how this design could go wrong, and fix that now.', tell: 'Imagine the design has failed. Name the three most likely reasons, and change the chart so each is prevented or caught early.' },
  { n: 11, stage: 'Design', name: 'A second opinion', what: 'A fresh look at the design by a reviewer who has not seen the reasoning.', tell: 'An outside reviewer who has not seen this conversation checks the design. Do not review it yourself. If their review is in "Outside review" below, go through its issues with the person one at a time, most serious first, in plain words, and change the chart where the person agrees. If it is not there yet, tell the person the reviewer is still looking and wait.', light: true },
  { n: 12, stage: 'Plan', name: 'Split into phases', what: 'Cut the work into phases, each one useful on its own.', tell: 'Group the steps into phases that each end in something the person can see working. Mark the phases on the chart. Say what must be finished before what, and which phases can run at the same time.' },
  { n: 13, stage: 'Plan', name: 'Head off build mistakes', what: 'Think through how carrying it out could go wrong.', tell: 'For each phase, name what is most likely to go wrong while building it and add a check or a fallback to the plan for it.' },
  { n: 14, stage: 'Plan', name: 'Break into tasks', what: 'Turn each phase into small tasks an agent can pick up.', tell: 'Open each step that is too big and break it into its own smaller steps, each small enough to do and check in one sitting. Give every handoff a passing grade. Mark the tasks that do not wait on each other so they can run at the same time, and drop any task that adds little.' },
  { n: 15, stage: 'Plan', name: 'Look for contradictions', what: 'Check that no two parts of the plan disagree.', tell: 'Read the whole plan for parts that contradict each other, steps nobody owns, and handoffs with no passing grade. List them and fix them.', light: true },
  { n: 16, stage: 'Check', name: 'Safety net', what: 'The extra safety checks you switched on are run over the plan.', tell: 'Run each safety check that is switched on (listed below) over the whole plan. If none are on, say so in one line and move on.', light: true },
  { n: 17, stage: 'Check', name: 'How deep to go', what: 'A small, cheap AI decides how much checking this project needs and suggests extra checks.', tell: 'Say in one line whether this project needs the full path or the short one, and why.' },
  { n: 18, stage: 'Check', name: 'Independent check', what: 'The finished plan is checked by a reviewer with fresh eyes.', tell: 'An outside reviewer who has not seen this conversation checks the finished plan. Do not review it yourself. If their review is in "Outside review" below, go through its issues with the person one at a time, most serious first, in plain words, and fix what the person agrees to. If it is not there yet, tell the person the reviewer is still looking and wait.' },
  { n: 19, stage: 'Check', name: 'Ready to run', what: 'The plan is written out for an agent to carry out.', tell: 'Tell the person the plan is ready, say where the written plan is (the Plan panel), and stop planning.' },
];
// Extra checks. All off to start. The small AI may suggest some; the person says yes or not now, or flips them in the strip.
export type Check = { id: string; at: 9 | 16; name: string; what: string; tell: string };
export const CHECKS: Check[] = [
  { id: 'trades', at: 9, name: 'The right trades', what: 'Which kinds of expert would normally be involved, and what each would insist on.', tell: 'name the professions that would normally be involved and what each would insist on' },
  { id: 'specialists', at: 9, name: 'Specialist views', what: 'Separate specialists each look at the design on their own.', tell: 'look at the design as two or three separate specialists who do not confer, and report where they disagree' },
  { id: 'numbers', at: 9, name: 'Do the numbers work', what: 'Check any science or maths the design leans on.', tell: 'check any science, maths or measurements the design depends on, and say what is unproven' },
  { id: 'money', at: 9, name: 'Can you afford it', what: 'What it costs to build and to keep running.', tell: 'estimate what it costs to build and to run, and whether that fits what the person said they can spend' },
  { id: 'safety', at: 9, name: 'Safe and legal', what: 'Safety, legal and day-to-day running risks.', tell: 'name the safety, legal and day-to-day operating risks and how the design handles each' },
  { id: 'otherways', at: 9, name: 'Other ways to do it', what: 'Two different designs, compared with this one.', tell: 'sketch two different ways to do it and say why the current design is or is not the better one' },
  { id: 'risk', at: 16, name: 'What could go wrong', what: 'A list of risks, with what to do about each.', tell: 'list the main risks with how likely and how bad, and a response for each' },
  { id: 'fallbacks', at: 16, name: 'Fallbacks', what: 'A plan B for the parts most likely to fail.', tell: 'give a plan B for each part most likely to fail' },
  { id: 'rounds', at: 16, name: 'Go round again', what: 'Improve the plan in a second pass.', tell: 'go over the plan a second time and improve the weakest part' },
  { id: 'attack', at: 16, name: 'Try to break it', what: 'A reviewer whose only job is to find holes.', tell: 'attack the plan as a reviewer whose only job is to find holes, then fix what holds up' },
];
export type Planning = { agreed?: boolean; hold?: string; step: number; short: boolean; offered: Record<string, 'asked' | 'yes' | 'no'>; gated: boolean; started?: { ok: boolean; line: string }; expert: Record<number, { yes: boolean; why: string }>; review?: Record<string, { yes: boolean; verdict: string; why: string; by: string }> };
export const startPlanning = (): Planning => ({ step: 1, short: false, offered: {}, gated: false, expert: {} });
// the steps a plan actually goes through: the short path leaves the optional ones out
// (a step whose extra checks you switched on is never left out)
const skipped = (s: Step, short: boolean, on: Record<string, boolean>) => short && !!s.light && !CHECKS.some((c) => c.at === s.n && on[c.id]);
export const pathSteps = (short: boolean, on: Record<string, boolean> = {}) => STEPS.filter((s) => !skipped(s, short, on));
export const stepAt = (n: number) => STEPS.find((s) => s.n === n) || STEPS[0];
// the step after n on the path the person is on (the short path leaves out the optional ones)
export const after = (n: number, short: boolean, on: Record<string, boolean> = {}) => { let m = n + 1; while (m < 19 && skipped(stepAt(m), short, on)) m++; return Math.min(19, m); };
// The AI says the idea back and asks this. The plan stays at step 3 until the person says yes.
const YES = /^((yes|yep|yeah|correct|exactly|right|spot on|sounds good|please|thanks|that ?(is|s) (right|correct|it)|you got it) ?)+$/;
// what the person's message answers: true or false to "Is that right?", null if it was not asked
export function hearAnswer(p: Planning, lastAi: string, said: string): boolean | null {
  if (p.step !== 3 || !/is that right\?/i.test(lastAi)) return null;
  return YES.test(said.toLowerCase().replace(/['\u2019]/g, '').replace(/[^a-z]+/g, ' ').trim());
}
export const heldAt = (p: Planning, to: number) => p.step <= 3 && to > 3 && !p.agreed;
// The line or two the AI is given each turn.
// The app counts, the AI judges: without these it cannot see what is loose or ungraded, and would have to guess.
export function readyFacts(nodes: any[], edges: any[], contracts: Record<string, { grade?: string }>, notes: { text?: string; kind?: string }[]): string {
  const name = (id: string) => nodes.find((n) => n.id === id)?.data?.label ?? id, some = (l: string[]) => (l.length ? `${l.slice(0, 12).join('; ')}${l.length > 12 ? `; and ${l.length - 12} more` : ''}` : 'none');
  const alone = nodes.filter((n) => !edges.some((e) => e.sourceNodeID === n.id || e.targetNodeID === n.id)).map((n) => n.data?.label);
  const loose = notes.filter((n) => !n.kind).map((n) => String(n.text || 'a picture').slice(0, 80));
  const open = edges.filter((e) => !String(contracts[e.data?.id]?.grade || '').trim()).map((e) => `${name(e.sourceNodeID)} to ${name(e.targetNodeID)}${e.data?.role === 'error' ? ' (goes back after a failure)' : ''}`);
  return `Counted by the app for that check. Steps connected to nothing: ${some(alone)}. Loose ideas on the scratch pad: ${some(loose)}. Handoffs with no passing grade: ${some(open)}.`;
}
const CHECKED = 'check three things yourself and fix or ask about any that fail: every step is connected to another step; no loose ideas are left on the scratch pad; every handoff has a passing grade.';
export function guide(p: Planning, on: Record<string, boolean>): string {
  const s = stepAt(p.step); const checks = CHECKS.filter((c) => c.at === s.n && on[c.id] && !REVIEWS[c.id]);
  const free = CHECKS.filter((c) => !on[c.id] && !p.offered[c.id]);
  if (on.no_path) return `Before you first call the plan ready, ${CHECKED} Do this once, not every turn, and do not show it to the person as a list or as boxes to tick.`;
  return [
    `Planning path: step ${s.n} of 19, "${s.name}" (part: ${s.stage}${p.short ? ', short path' : ''}). At this step: ${s.tell}`,
    on.expert && p.expert?.[s.n]?.yes ? 'An expert has researched this step. Their findings are in "Expert findings" below: work to that standard, and when you repeat one of their findings keep its source number in square brackets.' : '',
    // what happened to this step's outside reviews, said plainly so the planner never fills the gap itself
    ...reviewKindsAt(s.n, on).map((k) => { const r = p.review?.[`${s.n}:${k}`]; return !r ? '' : r.yes ? `The outside review "${REVIEWS[k].name}" is done (verdict: ${r.verdict}). It is in "Outside review" below.` : `The outside review "${REVIEWS[k].name}" could not be run (${r.why}). Tell the person plainly that this check has NOT been done. Do not do it yourself in its place.`; }),
    checks.length ? `Switched on for this step: ${checks.map((c) => c.tell).join('; ')}.` : '',
    s.n >= 18 ? `Before the plan is called ready, ${CHECKED}` : '',
    s.n === 3 && !p.agreed ? 'The person has not yet said yes to your summary, so the plan stays at step 3. If they said no or changed something, take it in, say the idea back again and ask again.' : '',
    s.n === 19 || (s.n === 3 && !p.agreed) ? '' : `When this step is done, say so in a few words and put {"op":"plan_step","to":${after(s.n, p.short, on)}} in the CHART list. Do not skip ahead unless the person asks.`,
    (s.n === 8 || s.n === 12 || s.n === 17) && free.length ? `If one extra check would clearly help this project, offer it with {"op":"offer_check","id":"one of: ${free.map((c) => c.id).join(', ')}"}; at most one per reply.` : '',
  ].filter(Boolean).join(' ');
}
// What the small AI is asked at step 17, in as few words as will do.
export const gateAsk = (cards: string) => `A beginner is planning this project:\n${cards.slice(0, 1500)}\n\nAnswer with one line of JSON and nothing else: {"short": true if the project is small enough to skip the optional planning steps, otherwise false, "checks": [up to three ids of extra checks clearly worth doing, or none]}. The ids: ${CHECKS.map((c) => `${c.id} (${c.what})`).join('; ')}`;

// "Call an expert". A setting, off to start, and the person's choice alone. When it is on, a separate agent (see expert.js)
// researches the field at the steps in EXPERT_AT and hands back findings, which go on the scratch pad.
// the steps the switch applies to: looking for what already exists, and drawing the design
export const EXPERT_AT = [5, 8];

// Spec Kit (github/spec-kit). Each of its commands has a place on the path. The first seven run while planning and each
// leaves a document; the last two are written into the finished plan for the agent that builds it.
// "first" means the command runs as the step opens; the others run as the step closes, before the path moves on.
export type KitItem = { id: string; paper: string; at: number; first?: boolean; name: string; tab: string; what: string; needs: string[]; template?: string; file: string };
export const KIT_PATH: KitItem[] = [
  { id: 'constitution', paper: 'rules', at: 1, first: true, name: 'House rules', tab: 'Rules', what: 'A short list of what must always be true for this project. Every later step is held to it.', needs: [], template: 'constitution', file: 'constitution.md' },
  { id: 'specify', paper: 'spec', at: 3, name: 'Write the spec', tab: 'What I want', what: 'What was said in the interview and the hard questions, written down as who uses it, what they do, and how to tell it works.', needs: ['rules'], template: 'spec', file: 'spec.md' },
  { id: 'clarify', paper: 'clarify', at: 3, name: 'Close the gaps', tab: 'Gaps closed', what: 'Up to five questions, only about what the spec still leaves open.', needs: ['rules', 'spec'], file: 'clarifications.md' },
  { id: 'plan', paper: 'design', at: 8, name: 'Write the technical plan', tab: 'How to build it', what: 'How it will be built: the parts, what is stored, and what was decided and why.', needs: ['rules', 'spec'], template: 'plan', file: 'plan.md' },
  { id: 'checklist', paper: 'checklist', at: 11, name: 'Check the wording', tab: 'Wording check', what: 'A checklist that tests whether the requirements are clear and complete, before anything is built from them.', needs: ['rules', 'spec', 'design'], template: 'checklist', file: 'checklists/requirements.md' },
  { id: 'tasks', paper: 'tasks', at: 14, name: 'Write the task list', tab: 'Jobs to do', what: 'The work as small tasks in order, grouped so each part can be built and tried on its own.', needs: ['rules', 'spec', 'design'], template: 'tasks', file: 'tasks.md' },
  { id: 'analyze', paper: 'analysis', at: 15, name: 'Cross-check', tab: 'Cross-check', what: 'The spec, the technical plan and the task list are compared, and anything that disagrees or is missing is listed.', needs: ['rules', 'spec', 'design', 'tasks'], file: 'analysis.md' },
];
// the command that has to run now, if any: the earliest one whose document is not written yet
export function kitDue(p: Planning, on: Record<string, boolean>, papers: Record<string, string>, to = p.step): KitItem | null {
  if (on.no_path || on.no_kit) return null;
  return KIT_PATH.find((k) => !papers[k.paper] && (k.first ? k.at <= to : k.at < to || KIT_PATH.find((x) => x.id === p.hold)?.at === k.at)) || null;
}
export const kitGuide = (k: KitItem) => `Spec Kit: "${k.name}" has to be done ${k.first ? 'before anything else at this step' : 'before the path moves on'}. Its instructions are under "Spec Kit command" below. Do that now, and leave the planning step where it is until its document is written.`;
