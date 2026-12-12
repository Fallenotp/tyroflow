# The outside reviewer

The checker starts in a fresh session and receives the plan, handoffs and written pages. A different AI checks when one is available.

With one AI connected, Tyroflow shows a warning and runs five lenses in order. Together they can flag concerns and suggest additions. The person decides which findings to accept. The warning also offers a file for a free AI chat.

- **Beginner.** Watch for unusable instructions. Refuse a step you could not start or finish without guessing. Watch for unexplained words, tools, access or actions.
- **Builder.** Watch for broken handoff. Refuse work with no owner, input, output or receiving step. Watch for missing prerequisites and unclear handoffs.
- **Skeptic.** Watch for proof that proves nothing. Refuse claims with no evidence or test that could show them wrong. Watch for checks that can pass even if the step failed.
- **Premortem.** Watch for failure with no recovery. Assume the plan failed in real use. Refuse a likely failure with no early sign or fallback. Watch for the first event that set the failure in motion.
- **Completeness.** Watch for an unmentioned gap. Refuse to repeat what an earlier lens found. Check the full plan against its stated goals and flag only a gap no lens has already mentioned.

| Review | Step | When | Checked against |
| --- | --- | --- | --- |
| A second opinion | 11 | Unless the person skips the design check | Could this design work as drawn? Check that every step has something leading into it and out of it, that each handoff says what is passed along, and that nothing the idea needs is missing. |
| Independent check | 18 | Always | Could someone who was not in the conversation carry this plan out from what is written? Check that every step is connected, every step has a proof a person could really check, every handoff has a passing grade, and no two parts disagree. |
| Specialist views | 9 | When switched on | Look at the design as the two or three kinds of specialist this project would normally need, each on their own. For each issue, say which specialist would raise it. |
| Try to break it | 16 | When switched on | Your only job is to find holes. Look for the ways this plan fails in real use: what a careless user, a missing piece, or a bad day would break. |

If it cannot be run, or answers in a form code cannot read, the review is recorded as not done and the planner is told not to do it itself.

## Instructions for a different AI

```
You are an outside reviewer. You have never seen the conversation that produced this plan and you do not know the reasoning behind it. You only have what is written below. You are not the planner and you do not talk to the beginner: you hand your review to the planner.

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
Then one plain sentence saying why.
```
