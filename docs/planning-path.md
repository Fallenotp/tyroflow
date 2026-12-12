# The planning path, step by step

This is every step a plan goes through in Tyroflow, in order, with what the AI is handed at each one. It is written out from the app's own lists.

## What the AI reads

The AI does not read files from a folder while it talks to you. Each time you send a message, the app builds one bundle in code and hands it over. Nothing else is loaded.

| Piece | When it is sent | What it is |
|---|---|---|
| The rules | Every message | A short fixed text: speak plain English, how to change the chart, how to write a proof line. |
| The plan so far | Every message | One short line for each step on the chart, plus the full record of the one step or line you are pointing at. |
| The step line | Every message | One or two sentences saying which planning step you are on and what to do at it. |
| AI work estimate | At the cost checkpoint | Code estimates from the steps drawn so far and earlier AI use when recorded. The person sees it in plain words. |
| Field expert offer | When the plan names a field with no saved expert | Code spots the field. The expert runs only if the person accepts. |
| A Spec Kit command | Only on the turns where one is due | That command's instructions as Spec Kit wrote them, the template it fills in, and the Spec Kit documents it builds on. |
| The "how" skill | Only when you ask for a step to be explained | Lauren Tan's skill, in full. |
| Expert findings | Only when Call an expert is on, at the steps it covers | What the separate expert agent found, with its sources. |
| Your own skills and notes file | Only if you switch that on in Settings | Whatever your AI tool normally loads. Off to start, to keep the cost down. |

A Spec Kit command adds roughly this much to a message while it is due:

- House rules (constitution): about 2600 tokens
- Write the spec (specify): about 4700 tokens
- Close the gaps (clarify): about 3700 tokens
- Write the technical plan (plan): about 1800 tokens
- Check the wording (checklist): about 5500 tokens
- Write the task list (tasks): about 4300 tokens
- Cross-check (analyze): about 3100 tokens

## The steps

### Understand

- **Spec Kit: House rules** (constitution), before the step starts. A short list of what must always be true for this project. Every later step is held to it. It is kept as constitution.md.
1. **Say your idea.** You say what you want to make, in your own words.
2. **Interview.** The AI asks easy questions to draw the idea out.
3. **Hard questions.** The AI presses on anything still fuzzy until it is clear.
   - **Spec Kit: Write the spec** (specify), as the step closes. What was said in the interview and the hard questions, written down as who uses it, what they do, and how to tell it works. It is kept as spec.md. The path does not move on until it exists.
   - **Spec Kit: Close the gaps** (clarify), as the step closes. Up to five questions, only about what the spec still leaves open. It is kept as clarifications.md. The path does not move on until it exists.
### Find

4. **What you already have.** Look through your own files and past work for anything usable.
5. **What already exists.** Look for ready-made tools or projects that do this. An expert can be called in here.
6. **Borrow parts.** If nothing does the whole job, find the useful part of other projects. Left out on the short path.
7. **Prove the pieces fit.** Check the chosen pieces really work together before building on them.
8. **Check the AI cost.** See how much AI work the plan might take and where you can save.
### Design

9. **Draw the design.** The AI lays out how the whole thing works, step by step, on the chart. An expert can be called in here.
   - **Spec Kit: Write the technical plan** (plan), as the step closes. How it will be built: the parts, what is stored, and what was decided and why. It is kept as plan.md. The path does not move on until it exists.
10. **Extra looks.** Optional extra checks on the design. You choose which. Left out on the short path.
   - Extra check you can switch on: The right trades. Which kinds of expert would normally be involved, and what each would insist on.
   - Extra check you can switch on: Specialist views. Separate specialists each look at the design on their own.
   - Extra check you can switch on: Do the numbers work. Check any science or maths the design leans on.
   - Extra check you can switch on: Can you afford it. What it costs to build and to keep running.
   - Extra check you can switch on: Safe and legal. Safety, legal and day-to-day running risks.
   - Extra check you can switch on: Other ways to do it. Two different designs, compared with this one.
11. **Head off design mistakes.** Think through how this design could go wrong, and fix that now.
12. **A second opinion.** A fresh look at the design by a reviewer who has not seen the reasoning. Left out on the short path.
   - **Spec Kit: Check the wording** (checklist), as the step closes. A checklist that tests whether the requirements are clear and complete, before anything is built from them. It is kept as checklists/requirements.md. The path does not move on until it exists.
### Plan

13. **Split into phases.** Cut the work into phases, each one useful on its own.
14. **Head off build mistakes.** Think through how carrying it out could go wrong.
15. **Break into tasks.** Turn each phase into small tasks an agent can pick up.
   - **Spec Kit: Write the task list** (tasks), as the step closes. The work as small tasks in order, grouped so each part can be built and tried on its own. It is kept as tasks.md. The path does not move on until it exists.
16. **Look for contradictions.** Check that no two parts of the plan disagree. Left out on the short path.
   - **Spec Kit: Cross-check** (analyze), as the step closes. The spec, the technical plan and the task list are compared, and anything that disagrees or is missing is listed. It is kept as analysis.md. The path does not move on until it exists.
### Check

17. **Safety net.** The extra safety checks you switched on are run over the plan. Left out on the short path.
   - Extra check you can switch on: What could go wrong. A list of risks, with what to do about each.
   - Extra check you can switch on: Fallbacks. A plan B for the parts most likely to fail.
   - Extra check you can switch on: Go round again. Improve the plan in a second pass.
   - Extra check you can switch on: Try to break it. A reviewer whose only job is to find holes.
18. **How deep to go.** A small, cheap AI decides how much checking this project needs and suggests extra checks.
19. **Independent check.** The finished plan is checked by a reviewer with fresh eyes.
20. **Ready to run.** The plan is written out for an agent to carry out.

### After planning: the building agent

Tyroflow stops when the plan is handed over. These two Spec Kit commands are written into the plan for the agent that builds it.

1. **Build it** (implement). The building agent carries out the task list, one task at a time.
2. **Close the gap** (converge). The builder checks the result against the plan and adds any missing work to the task list.
