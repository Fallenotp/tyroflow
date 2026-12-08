// The planning path. Five words the person sees (Understand, Find, Design, Plan, Check) over the nineteen steps the AI
// walks through with them. Only the step the person is on is told to the AI each turn, in a line or two, so the path
// costs a few dozen words per message instead of the whole method every time.
export type Stage = 'Understand' | 'Find' | 'Design' | 'Plan' | 'Check';
export const STAGES: { id: Stage; says: string }[] = [
  { id: 'Understand', says: 'Get clear on what you want' },
  { id: 'Find', says: 'See what already exists' },
  { id: 'Design', says: 'Decide how it will work' },
  { id: 'Plan', says: 'Break it into work' },
  { id: 'Check', says: 'Make sure it holds up' },
];
// name and what: shown to the person. tell: what the AI is asked to do at that step. light: left out on the short path.
export type Step = { n: number; stage: Stage; name: string; what: string; tell: string; light?: boolean };
export const STEPS: Step[] = [
  { n: 1, stage: 'Understand', name: 'Say your idea', what: 'You say what you want to make, in your own words.', tell: 'Listen to the idea and say it back in one or two plain sentences. Put it on the chart as the first step. If it is already clear who it is for and what done looks like, go to step 3; if it is vague, go to step 2.' },
  { n: 2, stage: 'Understand', name: 'Interview', what: 'The AI asks easy questions to draw the idea out.', tell: 'The idea is still vague. Ask open, easy questions, one at a time: who it is for, what problem it solves, what done looks like. Stop when you could explain the idea to a stranger.' },
  { n: 3, stage: 'Understand', name: 'Hard questions', what: 'The AI presses on anything still fuzzy until it is clear.', tell: 'Press on what is still unclear or contradicts itself, one pointed question at a time. Name each assumption you are making and ask if it is right. Stop when nothing important is left to guess.' },
  { n: 4, stage: 'Find', name: 'What you already have', what: 'Look through your own files and past work for anything usable.', tell: 'Ask what the person already has that could be used: files, past projects, accounts, tools. If a folder was given, go by what is in it. List what is usable.' },
  { n: 5, stage: 'Find', name: 'What already exists', what: 'Look for ready-made tools or projects that do this.', tell: 'Look for ready-made tools, services or open projects that already do all or part of this. Name the best few with one line each on fit. Say plainly if one of them does the whole job.' },
  { n: 6, stage: 'Find', name: 'Borrow parts', what: 'If nothing does the whole job, find the useful part of other projects.', tell: 'Only if nothing found does the whole job: for each promising project, say in one sentence what its core does, which one to three parts could be reused, and give a verdict: reuse, adapt or skip.', light: true },
  { n: 7, stage: 'Find', name: 'Prove the pieces fit', what: 'Check the chosen pieces really work together before building on them.', tell: 'For the pieces chosen so far, say what each one hands to the next and whether that really fits. Flag any pair that has not been shown to work together and say the smallest test that would prove it.' },
  { n: 8, stage: 'Design', name: 'Draw the design', what: 'The AI lays out how the whole thing works, step by step, on the chart.', tell: 'Lay the design out on the chart: each part as a step, each handoff as a line saying what is passed along. Keep it as simple as will work.' },
  { n: 9, stage: 'Design', name: 'Extra looks', what: 'Optional extra checks on the design. You choose which.', tell: 'Run each extra check that is switched on (listed below) against the design, one at a time, and say what each one changes. If none are on, say so in one line and move on.', light: true },
  { n: 10, stage: 'Design', name: 'Head off design mistakes', what: 'Think through how this design could go wrong, and fix that now.', tell: 'Imagine the design has failed. Name the three most likely reasons, and change the chart so each is prevented or caught early.' },
  { n: 11, stage: 'Design', name: 'A second opinion', what: 'A fresh look at the design by a reviewer who has not seen the reasoning.', tell: 'Review the design as someone seeing it for the first time, with no memory of why choices were made. Say what is unclear, missing or over-built. Fix what the person agrees with.', light: true },
  { n: 12, stage: 'Plan', name: 'Split into phases', what: 'Cut the work into phases, each one useful on its own.', tell: 'Group the steps into phases that each end in something the person can see working. Mark the phases on the chart.' },
  { n: 13, stage: 'Plan', name: 'Head off build mistakes', what: 'Think through how carrying it out could go wrong.', tell: 'For each phase, name what is most likely to go wrong while building it and add a check or a fallback to the plan for it.' },
  { n: 14, stage: 'Plan', name: 'Break into tasks', what: 'Turn each phase into small tasks an agent can pick up.', tell: 'Open each step that is too big and break it into its own smaller steps, each small enough to do and check in one sitting. Give every handoff a passing grade.' },
  { n: 15, stage: 'Plan', name: 'Look for contradictions', what: 'Check that no two parts of the plan disagree.', tell: 'Read the whole plan for parts that contradict each other, steps nobody owns, and handoffs with no passing grade. List them and fix them.', light: true },
  { n: 16, stage: 'Check', name: 'Safety net', what: 'The extra safety checks you switched on are run over the plan.', tell: 'Run each safety check that is switched on (listed below) over the whole plan. If none are on, say so in one line and move on.', light: true },
  { n: 17, stage: 'Check', name: 'How deep to go', what: 'A small, cheap AI decides how much checking this project needs and suggests extra checks.', tell: 'Say in one line whether this project needs the full path or the short one, and why.' },
  { n: 18, stage: 'Check', name: 'Independent check', what: 'The finished plan is checked by a reviewer with fresh eyes.', tell: 'Check the finished plan as a reviewer with fresh eyes: could someone who was not in this conversation carry it out from the chart alone? List every gap.', light: true },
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
export type Planning = { step: number; short: boolean; offered: Record<string, 'asked' | 'yes' | 'no'>; gated: boolean; expert: Record<number, { yes: boolean; why: string }> };
export const startPlanning = (): Planning => ({ step: 1, short: false, offered: {}, gated: false, expert: {} });
// the steps a plan actually goes through: the short path leaves the optional ones out
// (a step whose extra checks you switched on is never left out)
const skipped = (s: Step, short: boolean, on: Record<string, boolean>) => short && !!s.light && !CHECKS.some((c) => c.at === s.n && on[c.id]);
export const pathSteps = (short: boolean, on: Record<string, boolean> = {}) => STEPS.filter((s) => !skipped(s, short, on));
export const stepAt = (n: number) => STEPS.find((s) => s.n === n) || STEPS[0];
export const stageOf = (n: number) => stepAt(n).stage;
// the step after n on the path the person is on (the short path leaves out the optional ones)
export const after = (n: number, short: boolean, on: Record<string, boolean> = {}) => { let m = n + 1; while (m < 19 && skipped(stepAt(m), short, on)) m++; return Math.min(19, m); };
// The line or two the AI is given each turn.
export function guide(p: Planning, on: Record<string, boolean>): string {
  const s = stepAt(p.step); const checks = CHECKS.filter((c) => c.at === s.n && on[c.id]);
  const free = CHECKS.filter((c) => !on[c.id] && !p.offered[c.id]);
  if (on.no_path) return '';
  return [
    `Planning path: step ${s.n} of 19, "${s.name}" (part: ${s.stage}${p.short ? ', short path' : ''}). At this step: ${s.tell}`,
    on.expert && p.expert?.[s.n]?.yes ? EXPERT : '',
    checks.length ? `Switched on for this step: ${checks.map((c) => c.tell).join('; ')}.` : '',
    s.n === 19 ? '' : `When this step is done, say so in a few words and put {"op":"plan_step","to":${after(s.n, p.short, on)}} in the CHART list. Do not skip ahead unless the person asks.`,
    (s.n === 8 || s.n === 12 || s.n === 17) && free.length ? `If one extra check would clearly help this project, offer it with {"op":"offer_check","id":"one of: ${free.map((c) => c.id).join(', ')}"}; at most one per reply.` : '',
  ].filter(Boolean).join(' ');
}
// What the small AI is asked at step 17, in as few words as will do.
export const gateAsk = (cards: string) => `A beginner is planning this project:\n${cards.slice(0, 1500)}\n\nAnswer with one line of JSON and nothing else: {"short": true if the project is small enough to skip the optional planning steps, otherwise false, "checks": [up to three ids of extra checks clearly worth doing, or none]}. The ids: ${CHECKS.map((c) => `${c.id} (${c.what})`).join('; ')}`;

// "Call an expert". A setting, off to start. When it is on, the small AI is asked at each step whether that step is worth
// doing to a professional's standard for this project. Only when it says yes is the main AI told to go deeper, and it
// tells the person what the expert view adds before using it. The wording follows Felix Rieseberg's "deeper, not bigger"
// prompt: same goal and scope, a higher standard for the same outcome.
export const EXPERT = 'An expert has been called in for this step. Deeper, not bigger: keep the same goal and scope. First tell the person, in four short plain lines: (1) what a top professional in this field would do here that they did not ask for; (2) the rawest material that professional would start from, instead of something already digested; (3) the specific methods and tools they would use; (4) what, other than you or the person, would show the result is right. Then do this step to that standard.';
export const expertAsk = (cards: string, n: number) => { const s = stepAt(n); return `A beginner is planning this project:\n${cards.slice(0, 1200)}\n\nThey are about to do this planning step: "${s.name}" (${s.what})\n\nWould doing this step the way a top professional in the field would (rawer sources, sharper methods, an outside check that the result is right) clearly change the result for this project? Say no for steps that are only talking things through, and for small simple projects. Answer with one line of JSON and nothing else: {"expert": true or false, "why": "one short plain sentence the beginner will read"}`; };
