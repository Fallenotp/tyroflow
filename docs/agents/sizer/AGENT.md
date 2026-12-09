# The sizer: its one instruction

Written out from the app's own code by `app/scripts/write-agents.mjs`. Do not edit by hand: change the code and run the script.

- A separate, small, cheap call (the quick model), made once when the path reaches step 17, "How deep to go".
- It never talks to the person. It answers with one line that code reads.
- It has no soul and no other rules.

## What it is sent

```
A beginner is planning this project:
(one short line per step on the chart, up to 1500 characters)

Answer with one line of JSON and nothing else: {"short": true if the project is small enough to skip the optional planning steps, otherwise false, "checks": [up to three ids of extra checks clearly worth doing, or none]}. The ids: trades (Which kinds of expert would normally be involved, and what each would insist on.); specialists (Separate specialists each look at the design on their own.); numbers (Check any science or maths the design leans on.); money (What it costs to build and to keep running.); safety (Safety, legal and day-to-day running risks.); otherways (Two different designs, compared with this one.); risk (A list of risks, with what to do about each.); fallbacks (A plan B for the parts most likely to fail.); rounds (Improve the plan in a second pass.); attack (A reviewer whose only job is to find holes.)
```
