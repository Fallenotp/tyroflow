# How Tyroflow saves

## What always holds

1. Every change has one name from the moment it is made. What it says never changes after that, and with that name it counts exactly once, however often it is sent or read.
2. A change stays on the device where it was made until the place where the record lives has said that it has that change, on the disk and not only on its way there; closing the page, a second tab or a lost connection does not alter this.
3. Nothing that arrives replaces anything: what a page knows and what the record holds only grow, and an answer that is old or incomplete takes nothing away.
4. Two writers never write the same piece of the record, unless adding a line is all that either can do to it.
5. Every device that has heard everything shows the same, in the same order, and there is one order everywhere: the time of the change. The time of a change is always later than that of everything its maker had seen, whatever the clock says. The changes of the versions before keep the order of their lines, because their times are not exact; a new change has a name that begins with ~.
6. An answer that comes later is read from and written into the plan in which it was asked, and nothing from elsewhere moves the chart while a hand holds it.
7. What cannot be saved is kept and the person is told; what cannot be read is never taken for empty, stays where it is, and the person is told of that too.

The entries of a plan that is shipped beside the app keep the time that the file gives them; everything made after they arrived comes after them. A copy of a plan names every change that counted in its original when it was made, so nothing that happens to the original later changes the copy. A version before does not know these names and goes by the place in the record; it shows a copy differently only where something came to the original later.

Two exceptions, and the person is told of both: a device without room (or without storage) keeps a change in the open window only, and a change that is too big stays on its own device, in the place where it was made.

When two devices change the same text without having heard of each other, both changes are in the record and the later one by its time is shown. An undo, a redo and going back in the history name what their maker saw and concern only that; what comes later from a device that was away stays. Two pages of one person that did not hear of each other count as two devices.

## The one way

`app/src/ledger.ts` is the only code in the page that keeps, sends and receives changes. `log()` in `record.ts` is its only way in, and what is shown is worked out from its list. A place where the record lives can do two things: `add` changes, and tell what it has. There are three: the helper's file, Claude's store, and this browser when there is neither.
In the helper, `app/helper/record-file.mjs` is the only code that touches the record. It can add a line and read. It cannot replace anything, and it takes away one thing only: a last line that was cut off, which nobody was ever told of.

## Every place that writes or replaces saved work

| Where | What it wrote before | What it does now |
|---|---|---|
| record.ts `log`, no helper | the whole list of this tab over the whole list in the browser: two tabs lost each other's work | one entry per change, by its name |
| notebook-explain.mjs | a new file for every explainer; a chat message names it | unchanged: nothing is written over |
| record.ts `keepUnsent`, taking over from another tab | one list per tab, moved from tab to tab | one entry per change, by its name; nobody takes it over |
| record.ts `sendUnsent` | its own loop, dropped what the helper refused | the ledger's loop; what is refused is kept and shown |
| record.ts `flush` for Claude | a page of the log, put together from what it had last heard | pages that only this open tab writes, put together from what it wrote itself |
| record.ts `pull` and the Claude snapshot | replaced the list on the screen | hands over what it heard; the ledger adds it |
| record.ts `addShipped` | many changes through `log`, with new names on every device | the same names everywhere, so a plan is added once, and one that was cut off is finished |
| server.mjs `/api/log` | added a line | record-file.mjs, the same rules, nothing else can write |
| server.mjs `/api/chart` | a drawing made from the record; the latest writer wins | still replaced: it can be made again from the record and nothing is read back from it |
| memory.mjs `save`, `forget` | one at a time already, but a file that could not be read counted as empty and was then replaced | a file that cannot be read stops the change |
| server.mjs `saveLocal`, the notebook of a plan | read the file, then replaced it; one that could not be read counted as empty | the same rule |

## The way back

On the computer with the helper the version before reads everything that this one writes. It goes by the order of the lines; that is another order only where two devices worked at the same moment, or where a shipped plan was completed later. A helper of the version before says that it saved without naming the change; that is accepted, because it would write a change down again each time it is asked. Inside Claude it does not count by name: two open pages can both have sent the same change, and the version before would count it twice. So inside Claude nobody goes back to a version before this one. In a browser without a helper the version before reads only its own long list, not what this one wrote.

Not plan work, one value each, the last choice counts: look and text size, panel order, model, usage sharing, passcode, keys.
