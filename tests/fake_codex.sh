#!/bin/sh
# stand-in for the Codex command in tests: records its arguments and writes the answer to the file named after -o
[ "$1" = "--version" ] && { echo "codex-cli 0.0.0"; exit 0; }
fixture="${FAKE_FIXTURE_DIR:-/tmp}/fake_codex_args.txt"
printf '%s\n' "$@" > "$fixture"
out=""; prev=""
for a in "$@"; do [ "$prev" = "-o" ] && out="$a"; prev="$a"; done
[ "$prev" = "-" ] && cat >> "$fixture"
if [ -n "${FAKE_CODEX_REPLY:-}" ] && [ -f "$FAKE_CODEX_REPLY" ]; then
  cat "$FAKE_CODEX_REPLY" > "$out"
  exit
fi
printf '%s\n' 'ISSUES' '1. [serious] Nothing says who pays for the flour. | Add a step for buying supplies.' '' 'VERDICT' 'revise' 'One gap found by a different AI.' > "$out"
