#!/usr/bin/env bash
# The town hall refuses Netlify's servers, so the feed is read from here, with exactly the version that is live (docs/LIVE_COMMIT).
# Needs access to the live store: NETLIFY access of this environment (the proxy adds the key), or KIDDU_BLOBS_TOKEN.
# About once a week it also refreshes the places (playgrounds, parks, libraries) with OpenStreetMap's daily change files.
# To try it without the live store: KIDDU_STORE_DIR=/some/folder scripts/morning-read.sh
set -euo pipefail
cd "$(dirname "$0")/.."
here=$PWD; live=$(tr -d '[:space:]' < docs/LIVE_COMMIT)
[[ $live =~ ^[0-9a-f]{40}$ ]] || { echo "FAILED: docs/LIVE_COMMIT is not a commit"; exit 1; }
git cat-file -e "$live^{commit}" 2>/dev/null || git fetch -q --depth 1 origin "$live"
dir=$(mktemp -d); trap 'cd "$here"; git -C "$here" worktree remove --force "$dir/live" >/dev/null 2>&1 || true; rm -rf "$dir"' EXIT
git worktree add -q --detach "$dir/live" "$live"
cd "$dir/live/kiddu-santcugat"
npm ci --no-audit --no-fund --silent
npm run --silent config >/dev/null
if [[ -z ${KIDDU_STORE_DIR:-} ]]; then
  export KIDDU_BLOBS_SITE_ID=${KIDDU_BLOBS_SITE_ID:-cb8a0a64-2c6c-4df5-8378-971c2ded0fb2} KIDDU_BLOBS_TOKEN=${KIDDU_BLOBS_TOKEN:-proxy-injected}
fi
unset KIDDU_TEST_HOOKS KIDDU_SITE_OVERRIDES KIDDU_SOURCES_PATH KIDDU_NOW
export NODE_USE_ENV_PROXY=1 NODE_NO_WARNINGS=1
feed=0; timeout 120 npx tsx --conditions=react-server "$here/scripts/read-feed.mts" || feed=$?
# The feed comes first and decides the result: a place that is not refreshed today can wait until tomorrow, a cancelled event cannot.
timeout 420 npx tsx --conditions=react-server "$here/scripts/read-places.mts" || echo "PLACES: see above; not urgent"
exit $feed
