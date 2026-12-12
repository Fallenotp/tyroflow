# Review: Tyroflow thinking add-ons

## Must fix

None found in the inspected diff or the three focused checks run for this review.

## Minor

- The estimated AI work is a rough planning aid: it assumes one reply per non-human step and averages recorded token use across prior replies. It does not measure the selected model or effort per step. The UI labels it as an estimate and avoids showing token counts to the person.
- The payments, plain-plan, saved-expert, and manual-consent browser flows are described in the change and test fixture, but this review did not run the browser test because its helper binds port 4332, outside the allowed 4550–4559 range.

## Could not check

- A fresh app build, browser run, and screenshots. The report records overlapping `EEXIST`, a stalled Rsbuild build, and a stalled alternate Bun bundle; neither produced an HTML entry point. Those outcomes were not rerun.
- Flutter parity. The report says the Flutter shell has a Chat title and empty Plan tab and lacks the planning chat, expert offer, and written-plan screen. I did not find a corresponding screen to verify or change.
- The report's sample-plan export, walkthrough progression, TypeScript transpilation, browser-test parsing, personal-information scan, and remote-branch comparison were not independently rerun. The supplied builder proof records results, but it is not fresh output from this review.
- The finish receipt requested by the task could not be produced: the report says no current Claude transcript was available in this Codex session. No Claude transcript was supplied here.

## Fresh checks run

- `node tests/addons_unit.mjs` — `PASS cost checkpoint is step 8, estimates plan work, and keeps later step behavior`; final line `15/15 passed`.
- `/Volumes/Seagate/tyroflow/research/codex-build/.venv/bin/python tests/test_thinking.py` — `12 passed, 0 failed`.
- `node tests/review_unit.mjs` — `12 passed, 0 failed`.
- The add-ons unit check also printed `PASS build failures use five whys and the main rules stay within 6,195 characters`, `PASS the expert scan finds payment work, skips plain plans and recognizes existing experts`, and `PASS the short build brief comes first and keeps fixed instructions ahead of plan details`.
