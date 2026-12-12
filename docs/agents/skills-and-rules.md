# Skills and rules, and when each is called on

Written out from the app's own code by `app/scripts/write-agents.mjs`. Do not edit by hand: change the code and run the script.

## Always

- **The rules** (18 rules, about 1500 tokens): sent to the planner with every message. See `planner/AGENT.md`.

## One per planning step

The planner is told one of these lines, according to the step the person is on.

| Step | Name | What the planner is told to do | Also called at this step |
|---|---|---|---|
| 1 | Say your idea | Listen to the idea and say it back in one or two plain sentences. Put it on the chart as the first step. If it is already clear who it is for and what done looks like, go to step 3; if it is vague, go to step 2. | Spec Kit: constitution (as the step opens) |
| 2 | Interview | The idea is still vague. Ask open, easy questions, one at a time: who it is for, what problem it solves, what done looks like. Stop when you could explain the idea to a stranger. |  |
| 3 | Hard questions | Press on what is still unclear or contradicts itself, one pointed question at a time. Name each assumption you are making and ask if it is right. Stop when nothing important is left to guess. Then say in one line what the person is really trying to achieve, under the features they asked for. | Spec Kit: specify (as the step closes); Spec Kit: clarify (as the step closes) |
| 4 | What you already have | Ask what the person already has that could be used: files, past projects, accounts, tools. If a folder was given, go by what is in it. List what is usable. |  |
| 5 | What already exists | Look for ready-made tools, services or open projects that already do all or part of this. Name the best few with one line each on fit. Say plainly if one of them does the whole job. | the expert, if switched on |
| 6 | Borrow parts (left out on the short path) | Only if nothing found does the whole job: for each promising project, say in one sentence what its core does, which one to three parts could be reused, and give a verdict: reuse, adapt or skip. |  |
| 7 | Prove the pieces fit | For the pieces chosen so far, say what each one hands to the next and whether that really fits. Flag any pair that has not been shown to work together and say the smallest test that would prove it. |  |
| 8 | Check the AI cost | For each part that needs AI, what is the cheapest AI and least effort that will do it? How does the app’s estimate compare with what the plan calls for? What did we cut, and what existing proof lines show the result still works? Ask for any proof that is missing. |  |
| 9 | Draw the design | Lay the design out on the chart: each part as a step, each handoff as a line saying what is passed along. Keep it as simple as will work. Before drawing, settle these, one line each on the short path and more on a big project: for each part, can code that already exists do it, then a plain script, and only then an AI (use an AI only where nothing else will do); which parts overlap and can be merged or dropped; what is the simplest version that still does the job; and is each part worth what it costs to build and keep running. | Spec Kit: plan (as the step closes); the expert, if switched on; the sizer |
| 10 | Extra looks (left out on the short path) | Run each extra check that is switched on (listed below) against the design, one at a time, and say what each one changes. If none are on, say so in one line and move on. |  |
| 11 | Head off design mistakes | Imagine the design has failed. Name the three most likely reasons, and change the chart so each is prevented or caught early. |  |
| 12 | A second opinion (left out on the short path) | An outside reviewer who has not seen this conversation checks the design. Do not review it yourself. If their review is in "Outside review" below, go through its issues with the person one at a time, most serious first, in plain words, and change the chart where the person agrees. If it is not there yet, tell the person the reviewer is still looking and wait. | Spec Kit: checklist (as the step closes) |
| 13 | Split into phases | Group the steps into phases that each end in something the person can see working. Mark the phases on the chart. Say what must be finished before what, and which phases can run at the same time. |  |
| 14 | Head off build mistakes | For each phase, name what is most likely to go wrong while building it and add a check or a fallback to the plan for it. |  |
| 15 | Break into tasks | Open each step that is too big and break it into its own smaller steps, each small enough to do and check in one sitting. Give every handoff a passing grade. Mark the tasks that do not wait on each other so they can run at the same time, and drop any task that adds little. | Spec Kit: tasks (as the step closes) |
| 16 | Look for contradictions (left out on the short path) | Read the whole plan for parts that contradict each other, steps nobody owns, and handoffs with no passing grade. List them and fix them. | Spec Kit: analyze (as the step closes) |
| 17 | Safety net (left out on the short path) | Run each safety check that is switched on (listed below) over the whole plan. If none are on, say so in one line and move on. |  |
| 18 | How deep to go | Say in one line whether this project needs the full path or the short one, and why. |  |
| 19 | Independent check | An outside reviewer who has not seen this conversation checks the finished plan. Do not review it yourself. If their review is in "Outside review" below, go through its issues with the person one at a time, most serious first, in plain words, and fix what the person agrees to. If it is not there yet, tell the person the reviewer is still looking and wait. |  |
| 20 | Ready to run | Tell the person the plan is ready, say where the written plan is (the Plan panel), and stop planning. |  |

## Spec Kit commands (github/spec-kit, MIT licence)

Called by code, not by the planner's choice. A command is sent only while its document is not yet written, and the path cannot move on until it is.

| Command | Called at | Leaves this document | Reads these documents | Size while due |
|---|---|---|---|---|
| constitution: House rules | step 1, as it opens | constitution.md | none | about 2600 tokens |
| specify: Write the spec | step 3, as it closes | spec.md | rules | about 4700 tokens |
| clarify: Close the gaps | step 3, as it closes | clarifications.md | rules, spec | about 3700 tokens |
| plan: Write the technical plan | step 9, as it closes | plan.md | rules, spec | about 1800 tokens |
| checklist: Check the wording | step 12, as it closes | checklists/requirements.md | rules, spec, design | about 5500 tokens |
| tasks: Write the task list | step 15, as it closes | tasks.md | rules, spec, design | about 4300 tokens |
| analyze: Cross-check | step 16, as it closes | analysis.md | rules, spec, design, tasks | about 3100 tokens |
| implement: Build it | after hand-off, by the builder | none | the whole plan | written into the plan |
| converge: Close the gap | after hand-off, by the builder | none | the whole plan | written into the plan |

Each command is sent as Spec Kit wrote it, under this frame:

```
You are now running Spec Kit's "${name}" command (github/spec-kit, MIT licence). Its instructions are given below as Spec Kit wrote them. Four things are different here:
1. There is no code repository, shell or script. Skip every instruction to run a script, make a branch or a folder, or read or write a file.
2. The documents live inside this plan. The ones written so far are given below under "Spec Kit documents". The constitution is the document named rules.
3. When the command says to write or update a document, give the whole document in your reply, after what you say to the person, like this, on lines of their own:
PAPER ${paper}:
(the whole document, in Markdown)
END PAPER
Use these names: rules, spec, clarify, design (Spec Kit's plan.md), checklist, tasks, analysis. A document you give replaces the one of that name. If the command also changes another document (clarify updates the spec), give that one too.
4. The person is not an engineer. Speak to them in plain English and ask one question at a time. Keep Spec Kit's own headings and wording inside the documents. Do not ask again for anything the conversation or the plan already answers: take it from there. For "clarify", when the questions are finished or none are needed, give a document named clarify listing each question and its answer, or saying none were needed.
```

The person can switch Spec Kit off in Settings.

## Extra checks the person can switch on

Each is one line added to the planner's instructions at its step. None is a separate agent.

| Check | Called at | What the planner is told |
|---|---|---|
| The right trades | step 10 | name the professions that would normally be involved and what each would insist on |
| Specialist views | step 10 | look at the design as two or three separate specialists who do not confer, and report where they disagree |
| Do the numbers work | step 10 | check any science, maths or measurements the design depends on, and say what is unproven |
| Can you afford it | step 10 | estimate what it costs to build and to run, and whether that fits what the person said they can spend |
| Safe and legal | step 10 | name the safety, legal and day-to-day operating risks and how the design handles each |
| Other ways to do it | step 10 | sketch two different ways to do it and say why the current design is or is not the better one |
| What could go wrong | step 17 | list the main risks with how likely and how bad, and a response for each |
| Fallbacks | step 17 | give a plan B for each part most likely to fail |
| Go round again | step 17 | go over the plan a second time and improve the weakest part |
| Try to break it | step 17 | attack the plan as a reviewer whose only job is to find holes, then fix what holds up |

## The "how" skill (by Lauren Tan, MIT licence)

- Called only when the person asks for a step to be explained or written up in full. About 5200 tokens, for that one message.
- It is sent in full, with three changes stated at its top: it explains the plan, not code; the reader is a beginner; the result goes onto the step.

## The person's own skills and notes

- Off to start. In Settings the person can let their AI tool load their own skills and notes file, and their connected tools.
- Tyroflow does not choose when those are used. The AI tool does.

## Rules enforced by code, not by asking

- A Spec Kit document owed at a step holds the path at that step.
- Every change to the chart is written to the record before it is drawn, and can be undone.
- Every source the expert cites is opened and its quote checked.
- A step with no proof line is named to the planner on every message until it has one.
- Nothing yet stops a step being marked Done without its proof being checked. That check is not built.
