#!/bin/sh
# Runs the e2e suite in Playwright's Linux image (bun run test:e2e), so the
# screenshots render the same on every machine and in CI. The container's
# Linux node_modules live in a Docker volume, apart from this machine's.
# Arguments go to playwright test, e.g. --update-snapshots.
set -e
cd "$(dirname "$0")/.."
version=$(sed -n 's/.*"@playwright\/test@\([0-9.]*\)".*/\1/p' bun.lock)
exec docker run --rm --ipc=host \
  -v "$PWD":/work -v p2pgames-e2e-modules:/work/node_modules -w /work \
  "mcr.microsoft.com/playwright:v$version-noble" \
  sh -c 'cmp -s bun.lock node_modules/.installed-lock || {
      bun=$(node -p "require(\"./package.json\").packageManager") &&
        find node_modules -mindepth 1 -delete &&
        npx --yes "$bun" ci && cp bun.lock node_modules/.installed-lock
    } || exit 1
    exec npx playwright test "$@"' sh "$@"
