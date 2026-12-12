# The agents in Tyroflow

Written out from the app's own code by `app/scripts/write-agents.mjs`. Do not edit by hand: change the code and run the script.

Three AI agents take part while someone works in Tyroflow. A fourth, the builder, only comes in after the plan is handed over.

| Agent | What it does | Talks to the person | Its files |
|---|---|---|---|
| The planner | Leads the person along the planning path, draws on the chart, writes the Spec Kit documents | Yes | `planner/AGENT.md`, `planner/SOUL.md` |
| The expert | Researches the field at steps 5 and 8, hands findings to the planner | No | `expert/AGENT.md`, `expert/SOUL.md` |
| The sizer | One small call when looking for ready-made tools: whether to offer a short path and which extra checks to suggest | No | `sizer/AGENT.md` |
| The builder | Carries the finished plan out. Not part of Tyroflow. The written plan is its instructions | No | the written plan |

Every skill and rule, and the moment each is called on, is in `skills-and-rules.md`.

## What is true today

- No agent reads a file from a folder. The app builds each agent's instructions in code and sends them with the message.
- The planner has rules but no soul file in the app. `planner/SOUL.md` is a draft and is not sent to any AI.
- The expert's instructions are one text, named SOUL in the code. It is given in full in `expert/SOUL.md`.
- The sizer has one instruction and no soul.
- The reviewers at steps 9, 11, 16 and 18 are not separate agents. The planner is asked to look again "with fresh eyes". It still has the whole conversation, so it is not independent.
- The person's own skills and notes file are loaded only if they switch that on in Settings. It is off to start.
