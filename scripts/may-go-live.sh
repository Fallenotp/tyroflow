#!/bin/sh
# usage: sh scripts/may-go-live.sh <copy folder>
# Runs Tyroflow's tests, then builds the app, and prints one line: MAY GO LIVE (exit 0) or HELD BACK: <which test> (exit 1).
# It works on a throwaway copy of the folder, so it changes nothing there, and it never copies anything anywhere else.
held() { echo "HELD BACK: $1"; exit 1; }
[ -n "$1" ] && src=$(cd "$1" 2>/dev/null && pwd) || held "no such folder"
work=$(mktemp -d) || held "no temporary folder"
trap 'rm -rf "$work"' EXIT
trap 'exit 1' INT TERM
(cd "$src" && tar cf - --exclude .git --exclude node_modules --exclude app/data --exclude app/dist .) | tar xf - -C "$work" || held "the folder could not be copied"
# the copy's own packages, else a running Tyroflow's (only linked and read)
mods="$src/app/node_modules"; [ -e "$mods" ] || mods=${TYROFLOW_NODE_MODULES:-"$src/app/node_modules"}
[ -d "$work/app" ] && [ -e "$mods" ] && ln -s "$mods" "$work/app/node_modules"
export PYTHONDONTWRITEBYTECODE=1

set -- "$work"/app/test/*.test.mjs
[ -f "$1" ] || held "app/test (no tests found)"
for t; do
  (cd "$work/app" && node --no-warnings --test --test-timeout=600000 "test/${t##*/}") >"$work/out" 2>&1 || { tail -40 "$work/out" >&2; held "app/test/${t##*/}"; }
done
for f in "$work"/app/helper/*.mjs; do
  [ -f "$f" ] || continue
  node --check "$f" >&2 || held "node --check app/helper/${f##*/}"
done

# The app must build before any browser test runs. The copy starts with no app/dist, so the browser tests (see fresh_app.py) can only be served this build.
(cd "$work/app" && npm run build) >"$work/out" 2>&1 || { tail -40 "$work/out" >&2; held "app build"; }
mv "$work/app/dist" "$work/fresh-dist" && [ -f "$work/fresh-dist/index.html" ] || held "app build"
export TYROFLOW_FRESH_DIST="$work/fresh-dist"

# The browser tests print PASS/FAIL lines and exit 0 even on a FAIL. A test that cannot start (no playwright, no browser, a crash before its first line) is held back by name like any other failure: "not run" never passes.
py=python3; python3.11 -c 'import playwright' 2>/dev/null && py=python3.11
for t in "$work"/test_*.py; do
  [ -f "$t" ] || continue
  if (cd "$work" && "$py" "${t##*/}") >"$work/out" 2>&1; then
    grep -q '^FAIL ' "$work/out" && held "${t##*/}"
    grep -q ' passed$' "$work/out" || held "${t##*/}"
  else
    tail -20 "$work/out" >&2; held "${t##*/}"
  fi
done
echo "MAY GO LIVE"
