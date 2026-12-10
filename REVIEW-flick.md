# Flick gesture review

**Verdict: changes are needed before acceptance.**

Reviewed `codex/flick` at `dcdff5f26cb79b9a4bd27e0cce446cb61e6b2e5b` against `main` at `141674d4bc6fa75beb79ac9a46273444a4deb0f3`, the builder report, and item 2 of the handoff. I did not change the implementation.

## Must-fix

### 1. A slow drag that starts at a step edge is silently lost

**How to see it:** Open the chart, press 5 pixels inside the right edge of “Questions,” drag 120 pixels right over roughly 700 ms, then release. Repeat with touch. In both cases the step stays in place and no move, delete, or grapple is recorded. The local repro fixture beside the checkout runs both paths.

**Why:** `box.tsx:124-125` treats this start point as a grapple and disables the normal mouse drag. The move handler returns early for an edge start at `box.tsx:143`; release only grapples when the stroke passes the flick threshold at `box.tsx:155-157`. A slow drag therefore does nothing. This breaks ordinary dragging for the edge strip of every step. Preserve normal movement when an edge stroke is not a valid grapple.

### 2. Mouse flick checks did not pass consistently

**How to see it:** The focused `tests/test_flick.py` run through the local Chrome-backed wrapper produced 25/27 checks on one run, with the mouse grapple target and reopen-persistence checks failing. A repeat produced 23/25, with the mouse delete path failing. Touch gesture checks passed in both runs. Running the file directly with the configured Playwright browser timed out while opening the first page, so I used the local Chrome wrapper for those two runs.

The failures could come from test timing or from the mouse gesture path; I did not isolate the cause. The builder reports 27/27, but I could not reproduce a stable pass. Resolve the failure or establish a repeatable passing run before accepting mouse support.

## Minor

### 3. The manual does not mention the new gestures

The chart section of `docs/manual.md:96-108` documents dragging boxes and drawing lines by hand. `docs/manual.md:410-417` lists four removal methods, but not flick-to-delete, grapple, or flick-to-place. The README says the manual lists every control (`README.md:49`). A first-time user has no documented way to discover the new gestures.

### 4. Flick-to-place is limited to steps added with the “+” button

`chart-flick.ts:112-115` enables placement only when the record contains a human `add_box` event and no prior move for that step. If “new step” is intended to include an AI-added step, its first flick will be an ordinary move instead. I did not dynamically test that interpretation; the handoff does not say whether AI-added steps are included.

## What is right

- `npm run build` passed.
- The delete path checks release speed and travel, and requires the step to cross the visible chart boundary before removal (`chart-flick.ts:62-80`). Successful deletion uses the existing removal path, so Undo can restore the step and attached lines.
- The grapple path attaches to a visible step in the throw direction, avoids duplicate lines, and adds no line on a miss (`chart-flick.ts:168-204`).
- Placement records a move and uses a bounce when Playful motion is on, a glide when it is off. Reduced-motion preference disables these animations.
- I opened the frame sheets for all three GIFs. They show the step leaving, the arrow reaching its target, and the placed step overshooting then settling. No obvious clipping stood out.
- Focused regressions: trackpad 4/4; buttons 19/19; touch first 37/38, then 38/38 on the required repeat. The initial touch failure was the existing desktop-drag “written to the record” check.
- The focused flick run exercised short strokes, slow drags, missed grapples, placement with both motion settings, Undo/Redo, and page-error checks. Its touch paths passed; the mouse results are noted above.
- `git diff --check main...HEAD` passed. The changed-file privacy scan found no personal names, email addresses, Mac-specific paths, non-loopback private network addresses, or common credential markers.

## Could not check

- I did not run the full suite, as instructed.
- I did not open or deploy to the live app, and did not use port 4317.
- Touch was emulated in a desktop browser; I did not test a physical phone, tablet, mouse, or trackpad.
- I could not determine whether the mouse-only failures are caused by the app or the local test/browser timing.
- I did not dynamically test flick-to-place on an AI-created step.
- The build emitted Node module-type and `unpdf` critical-dependency warnings; I did not compare them against a baseline.
