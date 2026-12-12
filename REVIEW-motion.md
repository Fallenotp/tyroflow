# Motion change review

**Verdict:** No confirmed must-fix fault found in `d8ff6e0b688f06bca466e91df8aba0f4b0eace5d` (`codex/motion`). The change uses the full `motion` package, leaves the muse engine alone, and covers reduced motion and reading holds in the web implementation. This review is limited by the browser launch failure noted below.

## Must fix

None confirmed.

## Minor

- The recorded performance run shows the median p95 frame interval rising from 55 ms to 70 ms, and missed intervals rising from 11 to 13 per run. The five-run ranges overlap. The report acknowledges the shared-machine uncertainty; this is a follow-up measurement concern, not enough evidence to attribute a regression. See `motion-proof/benchmark-publish.log`.
- The report records +82,547 bytes minified and +30,240 bytes gzip across emitted JavaScript. The saved size log matches those figures. See `motion-proof/release-size.log`.
- Flutter’s checked branch is a shell with placeholder chart and chat panes. It implements panel motion with Flutter and records that its ease differs from the web spring. Native tidy and flick are described as belonging to the separate `codex/apps2` branch, so those are outside this diff.

## Could not check

- I started `TYROFLOW_TEST_CHROMIUM=/Volumes/Seagate/dev_caches/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-mac-arm64/chrome-headless-shell /Volumes/Seagate/tyroflow/research/codex-build/.venv/bin/python -u tests/test_motion.py` once. The helper returned HTTP 200 on port 4522, but the test did not reach an assertion or produce output; Chromium did not appear in the process list. The test process and port listener later disappeared without returning an exit line. A signal attempt was blocked with `PreToolUse hook: Compliance requires same-turn evidence or correction: G4`. The prior checker record has the same 180-second Chromium launch timeout for `test_motion.py` and `test_buildup.py` (`motion-review-checks.log`). I did not treat saved builder logs as fresh reruns.
- Fresh reruns of the other browser checks and Flutter widget tests were not completed. The Flutter executable is not available on `PATH` in this session. Saved builder evidence is in `motion-proof/test-motion.log`, `test-selection.log`, `test-flick-rerun.log`, `test-panels-rerun.log`, and `flutter-test-rerun.log`; those records show 3/3, both selection checks, 37/37, 20/20, and `00:43 +7: All tests passed!`, respectively. These are prior run outputs, not fresh checker results.
- The report’s own data says the native phone was not physically timed and the live app was not part of the test setup.
