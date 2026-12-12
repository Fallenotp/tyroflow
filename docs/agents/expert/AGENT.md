# The expert: when it is called and what it is handed

Written out from the app's own code by `app/scripts/write-agents.mjs`. Do not edit by hand: change the code and run the script.

- It is a separate agent. It runs only when the person switches on **Call an expert** in Settings. Off to start.
- It is called at step 5 (What already exists) and step 9 (Draw the design).
- It never talks to the person. Its findings go on the scratch pad and into the planner's next message.
- Through the helper it may search the web and open pages. Inside the Claude app it works from what it already knows.
- Code opens every source it lists and checks the quoted words are really on that page. A source that fails is marked.

## What it is sent

Its soul (see `SOUL.md`), then this, filled in by code:

```
The project so far (the steps on the beginner's chart):
(one short line per step on the chart, up to 2500 characters)

The step you have been called in for: "(the step's name)" ((what the step is for))
```
