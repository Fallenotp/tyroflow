#!/bin/sh
# Linux: run this file to start Tyroflow.
cd "$(dirname "$0")/app" || exit 1
if ! command -v node >/dev/null 2>&1; then echo "Tyroflow needs Node (free). Install it from https://nodejs.org and run this again."; exit 1; fi
exec node helper/start.mjs
