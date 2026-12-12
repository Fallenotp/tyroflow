// The outside reviewer. A separate, fresh agent that has not seen the conversation. It reads the plan and a standard,
// changes nothing, and hands back numbered issues and one verdict. The planner never reviews its own work in its place.
// Kept as plain JavaScript so the helper can load it as well as the page.

export const REVIEW_SOUL = `You are an outside reviewer. You have never seen the conversation that produced this plan and you do not know the reasoning behind it. You only have what is written below. You are not the planner and you do not talk to the beginner: you hand your review to the planner.

How you work:
- Read only. You change nothing and you rewrite nothing.
- Judge what is written, not what was probably meant. If something is not written down, it is missing.
- Look at the small things the planner is too close to see: a step with nothing leading to it, a handoff nobody could check, a proof that proves nothing, two parts that disagree, a word a beginner would not know.
- Do not flatter and do not pad. If the plan holds up, say so in one line.
- Say only what you can see in the plan. Never invent a fact about the project.

What you hand back, in plain English a non-engineer can follow, with nothing before or after it:

ISSUES
One line per issue, most serious first, in exactly this form (at most 8):
1. [serious] What is wrong, naming the step. | What could be done about it, one or two options.
The word in brackets is one of: serious (the plan will fail or mislead without a fix), worth fixing, small.
If there are no issues write the single line: none

VERDICT
One line, exactly one of: accept | accept with notes | revise
Then one plain sentence saying why.`;

// What each kind of review checks the plan against.
export const REVIEWS = {
  second: { at: 12, name: 'A second opinion', standard: 'Could this design work as drawn? Check that every step has something leading into it and out of it, that each handoff says what is passed along, and that nothing the idea needs is missing.' },
  final: { at: 19, name: 'Independent check', standard: 'Could someone who was not in the conversation carry this plan out from what is written? Check that every step is connected, every step has a proof a person could really check, every handoff has a passing grade, and no two parts disagree.' },
  specialists: { at: 10, name: 'Specialist views', standard: 'Look at the design as the two or three kinds of specialist this project would normally need, each on their own. For each issue, say which specialist would raise it.' },
  attack: { at: 17, name: 'Try to break it', standard: 'Your only job is to find holes. Look for the ways this plan fails in real use: what a careless user, a missing piece, or a bad day would break.' },
};
export const reviewKindsAt = (n, on = {}) => Object.entries(REVIEWS).filter(([k, r]) => r.at === n && (k === 'second' || k === 'final' || on[k])).map(([k]) => k);

export const reviewTask = (cards, kind) => `The plan (the steps on the beginner's chart, with what each hands to the next):\n${String(cards).slice(0, 150000)}\n\nWhat to check it against: ${(REVIEWS[kind] || REVIEWS.final).standard}`;

// Reads what the reviewer handed back. Anything that does not fit the form is dropped, so a rambling answer cannot pass as a review.
export function readReview(raw) {
  const text = String(raw || '').replace(/\r/g, '').replace(/\*\*|__/g, '');
  const vAt = text.search(/^\s*VERDICT\s*$/m);
  const body = (vAt >= 0 ? text.slice(0, vAt) : text).replace(/^[\s\S]*?^\s*ISSUES\s*$/m, '');
  const issues = [];
  for (const line of body.split('\n')) {
    const m = line.match(/^\s*(\d+)\.\s*\[(serious|worth fixing|small)\]\s*(.+)$/i); if (!m) continue;
    const [what, ...opts] = m[3].split('|');
    issues.push({ n: issues.length + 1, bad: m[2].toLowerCase(), what: what.trim().slice(0, 400), options: opts.join('|').trim().slice(0, 400) });
  }
  const after = vAt >= 0 ? text.slice(vAt).replace(/^\s*VERDICT\s*\n/, '') : '';
  const vm = after.match(/\b(accept with notes|accept|revise)\b/i);
  const verdict = vm ? vm[1].toLowerCase() : '';
  const why = after.replace(/^[\s\S]*?\b(accept with notes|accept|revise)\b[\s.:|-]*/i, '').trim().split('\n')[0].slice(0, 300);
  const none = /^\s*none\s*$/im.test(body);
  // a review counts only when it has a verdict, and either issues or a plain "none"
  return { ok: !!verdict && (issues.length > 0 || none), issues: issues.slice(0, 8), verdict, why };
}
