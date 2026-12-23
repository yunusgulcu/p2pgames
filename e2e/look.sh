#!/bin/sh
# The tables before and after a change (bun run look [commit]): photographed
# as they were at the commit (the last one, without its name), then as the
# files are now, both on this machine. Playwright's report opens on the ones
# that differ, before and after side by side. Then it's for your eyes: nothing
# says which of the two is right.
set -e
cd "$(dirname "$0")/.."
before=$(mktemp -d)
trap 'git worktree remove --force "$before/p2pgames"; rm -rf "$before"' EXIT
git worktree add --quiet --detach "$before/p2pgames" "${1:-HEAD}"
# a clone where the disk can (a Mac's), at no cost
cp -cR node_modules "$before/p2pgames/" 2>/dev/null ||
  cp -R node_modules "$before/p2pgames/"
# its own packages, where they've changed since
cmp -s bun.lock "$before/p2pgames/bun.lock" ||
  (cd "$before/p2pgames" && bun install --frozen-lockfile)
rm -rf test-results-look
(cd "$before/p2pgames" &&
  npx playwright test -c playwright.look.config.js --update-snapshots --reporter=line)
cp -R "$before/p2pgames/test-results-look" .
npx playwright test -c playwright.look.config.js
