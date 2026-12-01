#!/bin/sh
# Runs a Node hook script and retries it if Node itself crashes (exit code >= 128).
# Some Node versions (seen on 24.7, macOS) occasionally segfault on exit after
# spawning a child process; that must not silently skip a workflow check.
# Usage: run.sh <script.mjs>   (hook JSON arrives on stdin)
script="$1"
tmp=$(mktemp -d) || exit 1
trap 'rm -rf "$tmp"' EXIT
cat > "$tmp/in"
attempt=1
while :; do
  node "$script" < "$tmp/in" > "$tmp/out" 2> "$tmp/err"
  code=$?
  if [ "$code" -lt 128 ] || [ "$attempt" -ge 3 ]; then break; fi
  attempt=$((attempt + 1))
done
cat "$tmp/out"
cat "$tmp/err" >&2
exit "$code"
