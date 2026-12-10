# Usage sharing review

Reviewed `codex/usage` at `03c9642` against base `141674d` and item 7 of the handoff. The supplied `wt-` directory was on `codex/stick` with unrelated edits, so I used the clean `wt-usage` checkout on `codex/usage` and left `wt-` untouched. The builder's `REPORT-usage.md` is preserved.

## Findings

### MUST-FIX: the final usage choice is obscured on a phone

To reproduce, open a fresh browser at 390 × 844, dismiss the first-open notice, switch to Chat, start the tour, and advance to step 8 of 8. The final tour popover extends behind the phone's bottom bar and composer. The “Share numbers” and “Don't share” choices are covered, and the Done control is partly clipped. Playwright can still click the underlying buttons, so a successful click does not prove they are usable on screen.

The choice is added in `app/src/tour.ts:52-79`; its popover styling is in `app/src/friendly.css:724-738`. `tests/test_usage.py:189-200` checks the tour choice at the default desktop size. Its phone case checks the notice only (`tests/test_usage.py:210-215`). I reproduced the issue in `review-usage-proof/first-time-tour-mobile.png`. A first-time phone user cannot reliably make the requested privacy choice or finish the tour. I did not change the code.

### MINOR: the receiver accepts unlimited public writes

Send a valid six-number JSON body to `POST /usage` repeatedly. Each request is accepted and inserts a row (`receiver/worker.mjs:41-45`). The endpoint has no caller authentication or in-code rate limit. The README says any caller can write and leaves rate limits and retention to the host (`receiver/README.md:16-17`). This can inflate totals and consume write capacity. Configure rate limits and retention on the selected host before enabling a public receiver. No host was selected or deployed during this check.

## What is right

- `USAGE_URL` is empty by default; the sender returns without a request when it is empty or sharing is off. For configured receivers it sends only the six nonnegative integer fields, does not send note strings, does not backfill or retry, rejects redirects, and times out after three seconds (`app/helper/server.mjs:430-481`).
- The preference is saved by the helper and shared by connected devices. The first-open notice and Settings control use the same helper preference. The notice text and `SECURITY.md:15-32` accurately explain the default, payload, host-visible source IP, and opt-out behavior.
- The Worker accepts only `POST /usage`, rejects malformed or extra fields, stores the six numbers and its receipt time, and exposes no read route. The tests cover invalid reports, route and method restrictions, and storage failure without leaking internal details.
- The desktop notice, phone notice, Settings switch, and builder tour screenshots were readable. I opened all five builder PNGs, including `existing-tour/tour-choice.png`. There were no GIFs in the item 7 proof folder. The additional phone-tour screenshot is in the local review proof folder; proof images are not committed.

## Checks

- `npm run build` passed in 1m 42s. It emitted the existing Rsbuild module-type warning and an `unpdf` dependency warning. The `rtk` wrapper invocation stalled; the direct build passed.
- The requested venv run of `tests/test_usage.py` reached browser startup but the cached Playwright Chromium timed out. I ran a scratch copy with only the browser executable changed to the installed Chrome; all five usage test groups passed. The committed test file was not changed.
- The existing `tests/test_tour.py` passed 16 of 16 checks from a scratch copy adjusted to use port 4393, local temporary paths, and installed Chrome.
- `node --test receiver/tests/test_worker.mjs` passed 4 of 4 tests.
- A fresh TypeScript check emitted 10 diagnostics in existing `box.tsx`, `buildup.ts`, and `side-panels.tsx`. Their messages match the base commit's normalized diagnostics; these are not new item 7 errors.
- `git diff --check` passed. A scan of added branch lines found no machine-specific absolute paths, email addresses, or common credential patterns. This scan is a targeted check, not proof against every form of personal information.

## Could not check

- I did not deploy the Worker, configure Cloudflare D1, or test a live receiver. The Cloudflare runtime and production rate limits and retention remain unverified. Hostinger requires a receiver adapter that is not in this branch.
- I checked a phone-sized Chrome viewport, not a physical phone.
- No separate different-company model review was available. This report is the requested source and behavior check, not an external-model review.
- The bundled Playwright browser did not start; the usage and tour flows passed with installed Chrome instead.

## Closeout

| Question | Result |
| --- | --- |
| Fully done? | The review and targeted checks are complete. One MUST-FIX remains in the phone tour. |
| Anything needed from you? | Choose Cloudflare with D1, or Hostinger with a receiver adapter. |
| New debt? | Add host rate limits and retention; build the Hostinger adapter if that host is chosen. |
| Safe to close? | The usage feature is not ready to close until the phone tour choice is visible and rechecked. |

**Owner choice:** choose Cloudflare with D1, or Hostinger and a receiver adapter. Nothing was deployed.
