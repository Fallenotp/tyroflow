#!/bin/bash
# Mac: double-click this file to start Tyroflow.
cd "$(dirname "$0")/app" || exit 1
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
if ! command -v node >/dev/null 2>&1; then
  echo "Tyroflow needs Node (free). Get it from https://nodejs.org , install it, then double-click this file again."
  open "https://nodejs.org" 2>/dev/null
  read -n 1 -s -r -p "Press any key to close."
  exit 1
fi
node helper/start.mjs
