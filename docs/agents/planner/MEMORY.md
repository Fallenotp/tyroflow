# The planner: what it remembers

The planner can only propose a line with the `remember` action in its rules. Code in `app/helper/memory.mjs` decides.

| File | What it holds | When it is read |
| --- | --- | --- |
| person.md | Who the person is and how they like to work | Every message |
| lessons.md | Corrections the person made | Every message |
| plans/<plan>.md | What a plan settled, with reasons | First message when the person comes back to that plan; and at step 4 of a new plan |

Checks by code: the quote must be in something the person typed; a correcting line replaces the old one; each file has a size cap; the file is read back after each save. `node app/helper/memory.mjs check <folder>` checks a folder without changing it.
