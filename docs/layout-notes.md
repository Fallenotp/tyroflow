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

## Step 2: FlowGram's auto-layout

Read: the full description of the part (`@flowgram.ai/free-auto-layout-plugin`, version 1.0.16, MIT, by Bytedance), its options, and the parts of its code that deal with steps inside other steps.

- **It is already in Tyroflow's files.** It came in with the FlowGram editor. Tyroflow does not use it. The Tidy button uses a layout written for Tyroflow (`app/src/tidy.ts`).
- **What it is.** Dagre, a long-standing open layout method: it puts steps in ranks by what feeds what, orders each rank to cut down crossing lines, then spaces them.
- **Where it runs.** Inside the chart, in the browser. It needs no Node and no helper, so it works in the Claude app too.
- **How it is called.** One call, `AutoLayoutService.layout(options)`. It moves the steps itself and can animate the move and fit the view afterwards.
- **What it can be told.** Direction (left to right, or top to bottom), the gaps between steps and between ranks, which steps or lines to leave out, and whether to line steps up by their top edge.
- **Steps inside steps.** It lays out the inside of a container step first, then places the container. This is how it would handle areas.

What it does not do:

- It knows nothing of kinds. Colour by kind is Tyroflow's job either way.
- It does not route lines around boxes the way Archify does. FlowGram's own line drawing does that part.
- It does not measure and compare alternative layouts. It makes one layout.

## Archify or FlowGram

| | Archify's script | FlowGram's auto-layout |
|---|---|---|
| Runs in the Claude app | No, it needs Node | Yes |
| Runs through the helper | Yes | Yes |
| Areas | Yes, drawn around their members | Yes, as container steps |
| Tries for the best layout | Yes, compares alternatives | No, one pass |
| Time for 15 parts | About six seconds | Not measured yet |
| Size limit for its best work | 40 parts, 64 links | None stated |

## Step 3 trial: both layouts on the Tyroflow map (15 steps, 16 lines)

- FlowGram auto-layout, no areas: 12 ms to work out, branches kept in both directions. Going down, the lines still leave from the sides, so the ports must be switched as Tyroflow already does.
- FlowGram auto-layout, areas as containers: the inside of each area is laid out well. The areas themselves are stacked in one column, because lines that cross from one area to another do not count when the areas are placed. Lines given at the top level of `fromJSON` were not drawn across containers; `linesManager.createLine` drew them.
- Archify's script on the same map: 5.7 s, areas placed by the lines between them, kinds coloured.
- The direction button: right arrow is left to right, down arrow is top to bottom, angled arrow is automatic (down under 560 px wide, across otherwise). Going down, `tidy.ts` puts every step in one column on purpose, which hides branches.
- The trial code is on the branch `try-layout` (worktree), not in the product.
- Both together, tried: Archify's script gives a place for every step and every area; Tyroflow's own boxes are moved to those places with an animation, and the areas are drawn as frames behind them. It works. FlowGram draws the lines straight between the sides, so a few lines run across a step; Archify's own picture routes them around.

## Step 3 decided

- FlowGram's auto-layout runs everywhere, with its animation.
- When the helper is running, Archify's script gives the places for steps and areas, and Tyroflow moves its own steps there.
- The move is animated with FlowGram's own `startTween`, exported from `@flowgram.ai/core`. It is the same mover its auto-layout uses, so no animation code is written from scratch.
