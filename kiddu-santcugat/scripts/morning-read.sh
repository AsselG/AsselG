#!/usr/bin/env bash
# The town hall refuses Netlify's servers, so the feed is read from here, with exactly the version that is live (docs/LIVE_COMMIT).
# Needs access to the live store: NETLIFY access of this environment (the proxy adds the key), or KIDDU_BLOBS_TOKEN.
# About once a week it also refreshes the places (playgrounds, parks, libraries) with OpenStreetMap's daily change files.
# The live store also holds the families' data, so writing to it has to be asked for:
#   scripts/morning-read.sh --live                     the daily scheduled task
#   KIDDU_STORE_DIR=/some/folder scripts/morning-read.sh   to try it out
set -euo pipefail
if [[ ${1:-} == --live && -n ${KIDDU_STORE_DIR:-} ]]; then echo "NOT STARTED: --live and KIDDU_STORE_DIR are both set; which store is meant?"; exit 2; fi
if [[ ${1:-} != --live && -z ${KIDDU_STORE_DIR:-} ]]; then echo "NOT STARTED: use --live to write to the live store, or set KIDDU_STORE_DIR to try it"; exit 2; fi
cd "$(dirname "$0")/.."
here=$PWD; live=$(tr -d '[:space:]' < docs/LIVE_COMMIT)
[[ $live =~ ^[0-9a-f]{40}$ ]] || { echo "FAILED: docs/LIVE_COMMIT is not a commit"; exit 1; }
git cat-file -e "$live^{commit}" 2>/dev/null || git fetch -q --depth 1 origin "$live"
dir=$(mktemp -d); trap 'cd "$here"; git -C "$here" worktree remove --force "$dir/live" >/dev/null 2>&1 || true; rm -rf "$dir"' EXIT
git worktree add -q --detach "$dir/live" "$live"
cd "$dir/live/kiddu-santcugat"
npm ci --no-audit --no-fund --silent
npm run --silent config >/dev/null
unset KIDDU_TEST_HOOKS KIDDU_SITE_OVERRIDES KIDDU_SOURCES_PATH KIDDU_NOW
if [[ ${1:-} != --live ]]; then
  unset KIDDU_BLOBS_SITE_ID KIDDU_BLOBS_TOKEN
else
  export KIDDU_BLOBS_SITE_ID=${KIDDU_BLOBS_SITE_ID:-cb8a0a64-2c6c-4df5-8378-971c2ded0fb2} KIDDU_BLOBS_TOKEN=${KIDDU_BLOBS_TOKEN:-proxy-injected}
fi
export NODE_USE_ENV_PROXY=1 NODE_NO_WARNINGS=1
feed=0; timeout 120 npx tsx --conditions=react-server "$here/scripts/read-feed.mts" || feed=$?
# The feed comes first and decides the result: a place that is not refreshed today can wait until tomorrow, a cancelled event cannot.
timeout 420 npx tsx --conditions=react-server "$here/scripts/read-places.mts" || echo "PLACES: see above; not urgent"
exit $feed
