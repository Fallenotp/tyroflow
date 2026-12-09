# Layout notes

Working notes for the fix "plans that lay themselves out". Step 1: what Archify does, and what to lift.

Archify version read: 3.3.4 (Apache-2.0), its copy of 5 December 2026.

## What Archify does with a system that has no positions

Given a list of parts (each with a kind), the areas they belong to, and the links between them, Archify's script places every part, draws every area around its members, and routes every line. No AI is involved.

Tried on Tyroflow's own map (15 parts, 3 areas, 16 links, no positions given): it answered in under six seconds with a place and size for every part, a box for every area, and the points of every line.

The command: `archify validate architecture <file> --layout-json`. It is the same call Tyroflow already makes for the sample plan, with `workflow` in place of `architecture`.

## What it needs to be told

- **Each part's kind.** One of: frontend, backend, database, cloud, security, messagebus, external. (`renderers/architecture/render-architecture.mjs`, the legend list near line 97.)
- **Each area and its members.** An area has a label and the list of parts it wraps. Two kinds exist: region and security-group. (`schemas/architecture.schema.json`.)
- **Each link.** From, to, and a label.
- **`layout.mode: auto`.** The other mode, grid, expects positions to be given.

## The pieces, with where they live

| Piece | File | What it does |
|---|---|---|
| First layout | `renderers/architecture/automatic-placement.mjs`, `automaticComponentPositions` (line 777) | Orders parts by what feeds what, lays out each area's members, then fits the areas together. |
| Choosing a better layout | `renderers/architecture/render-architecture.mjs`, `chooseAutomaticPlacement` (lines 857 to 1026) | Tries other arrangements and keeps one only if it measures better: fewer crossings, then fewer bends, then shorter lines, then a smaller picture. It never accepts a layout where an area swallows a part that is not its member. |
| The moves it can try | `renderers/architecture/automatic-placement-candidates.mjs` (24 functions) | Centre a hub among its branches, fold a long chain, line up boxes that nearly face each other, move a shared neighbour, and so on. |
| Drawing lines around boxes | `renderers/architecture/routing.mjs` (2,800 lines) | Routes each line with right-angle bends, keeping clear of boxes, labels and area borders. |
| Workflow layout | `renderers/workflow/workflow-compiler.mjs` (6,258 lines, 164 functions) | The layout the sample plan uses today. |

## Limits found

- The improving step runs only for up to 40 parts, 64 links and 24 areas. Above that it tries one stronger ordering and stops.
- The script is a command-line program. It reads a file and needs Node. It cannot run inside a web page as it stands.

## What this means for the fix

- Lifting the code piece by piece is not realistic. It is about 15,000 lines that depend on each other.
- The realistic way is to run Archify's script whole and use its answer, as Tyroflow already does for the sample plan.
- Where it runs is still open: the helper on the computer has Node, the Claude app does not. That is step 3.

## Not read yet

- `routing.mjs` beyond its list of exports.
- `workflow-compiler.mjs` beyond its list of functions.
- 22 of the 24 moves in `automatic-placement-candidates.mjs`.
- `automatic-placement.mjs` beyond its list of functions.
