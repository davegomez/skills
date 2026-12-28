#!/bin/sh
# Runs server.ts in Bun, or in Node when Bun is not installed.
# The Bun flags are for safety: without them, Bun loads the .env of the project that you grill, and
# runs each "preload" script in its bunfig.toml.
server="$(dirname "$0")/server.ts"
if command -v bun >/dev/null 2>&1; then
  exec bun --no-env-file --config=/dev/null "$server" "$@"
elif node -e 'process.exit(process.features.typescript ? 0 : 1)' 2>/dev/null; then
  exec node "$server" "$@"
fi
echo "grill: install Bun (https://bun.sh), or Node 24 or later" >&2
exit 1
