# Independent review, round 18: `408c4c6..be35fce`, reviewed at be35fce (1 January 2027)

**Live website (be35fce): SAFE TO KEEP LIVE.** Until M2 is fixed, do not change the address of a feed in `config/sources.yaml` without the check that ROUNDS.md describes.

**Morning script, including the refresh of the places on 6 January: it may keep running as it is.** Until M1 is fixed, do not deploy a new `data/osm-extract.json`, also not after 6 January.

- Count: **0 BLOCKER, 2 MAJOR, 4 MINOR.** INTRODUCED against 640a5e8: M2, m3. PRE-EXISTING: M1, m1, m2, m4.
- By the stop rule the range is **not cleared**: two MAJORs are open. Neither happens by itself. M1 needs a new copy of the map, M2 a new feed address; both are changes the owner deploys.
- The refactor does what its commits say. [Certain] for what the probes did: party, community, cleanup, daily run and review form of the old and the new version gave the same pages, answers and stored documents.
- Going back to 640a5e8 is safe with data that be35fce wrote: see "Going back". It would bring nothing for the families' data, because that part is equal.

"Old" below is 640a5e8, unless it says 408c4c6. Nothing was sent to the live website, Netlify or the live store.

## MAJOR

### M1 - A place that moved waits with its OLD position when it was published with the editor's form
CONFIRMED, PRE-EXISTING (the rest of round 17 M2; the fix helps only in one of two cases). In scripts and website together.

- What is wrong: the fix lets a moved place go off once, so that it comes back "at its new position". But the review form marks every draft it publishes as edited, also when the editor changed nothing (`lib/contexts/gathering/application/review-draft.ts:53`; the old route did the same). The daily run does not change the place, text or position of an edited draft (`pipeline/gather/reconcile.ts:64-71`). So it comes back with the old position, and the page does not say so.
- Steps:
  1. An editor presses Publish on the page of a place, without touching a field.
  2. Somebody moves its outline on OpenStreetMap by more than 100 metres. The owner deploys a new `data/osm-extract.json`.
  3. First refresh: the place goes off and is named. Second refresh: it waits in the queue.
  4. The editor presses Publish again. A parent follows the map to the old address, which says "checked" with a date of today.
- P1 (`round18-moved.mts`), the library 2 km further south in the new copy:
  - published by the function alone, as the builder's test does: waits at 41.451372 (new). Right.
  - published by the form, nothing changed: `waiting: ... at 41.469372; questions ["Check: the source had taken it off and lists it again"]; differences shown: []`, and after Publish `families: PUBLIC at 41.469372, checked 2027-01-18` (old).
- `docs/ADMIN.md:57` warns only "if you had changed that place by hand". An editor who changed nothing will think it is not about them. `scripts/osm-changes.ts:4` and `scripts/osm/copy.ts:12-13` promise the new position without a condition. `tests/unit/read-places.test.ts` publishes with the function alone, so it cannot see this.
- [Guessing] The 19 places of today: ROUNDS.md says they were published "with the function behind the editor's button". If that left `edited` unset, they are in the good case until somebody publishes them again with the form. I could not look at the live store. [Likely] It is rare: a whole outline has to move.
- It does not touch 6 January: no new copy is checked in, and the daily files do not say that an outline moved.
- Fix: give places from the map the same treatment as events: remember the position the source gave, and when it is another one, show "the source and the draft differ" on the review page. Smaller: a place that comes back takes the position of the map unless the editor typed another point. Until then ADMIN.md should say: every place that is named "(moved on the map...)" must have its point corrected by hand. Let the test publish with the form.

### M2 - The open MAJOR of round 14 is now live: a feed address that cannot be read leaves cancelled events public, and nobody is asked
CONFIRMED, INTRODUCED against 640a5e8 (by deaa67f, which this deploy brought along). The builder wrote this down after the deploy, in 6f7af54 on the build branch.

- What is wrong: `pipeline/gather/sweep.ts:18-31` gives every event the new address before that address has been read once. `askAboutUnread` (`sweep.ts:108-120`) then finds an address that is in use and asks nothing.
- Steps: the owner changes the address of the feed, with a typing mistake or to one that refuses the script, and deploys. The town hall cancels an event. A parent opens it and goes.
- `round14-probe.mts`, V4 "new address fails; cancelled meanwhile", on the morning of the event:
  - 640a5e8: `"public":[]`, pending, "its source is no longer read, so nobody would notice a change or a cancellation".
  - be35fce: `"public":["Contes 2027-01-05T11:00 (auto)"]`, `"issues":[]`.
- The dashboard shows the error and the morning script reports a failed feed. So somebody who looks will see it.
- Fix, as in round 14: an address that has never been read is not yet the town's feed. Keep asking about events that still have the `moved` mark at the end of the daily run.

## MINOR

### m1 - "1 coses per fer": the count on `/hola` does not agree with its noun
CONFIRMED, PRE-EXISTING (0b47d54, live since this afternoon). `lib/advert-text.ts:20,30,40`; shown at `app/[lang]/hola/page.tsx:59`. Checklist 18.
- Steps: a parent opens `/hola` on a weekend with one thing on. H1: "1 coses per fer aquest cap de setmana", "1 cosas que hacer este fin de semana", "1 things to do this weekend". The map page says "1 cosa per fer" correctly.
- [Likely] It is not visible now, with 78 public items.
- Fix: a text for one and a text for more, as on the map page.

### m2 - "El que ve ara" on `/hola` leaves out today's events without a time
CONFIRMED, PRE-EXISTING (0b47d54). `app/[lang]/hola/page.tsx:38`: an event without a time starts at 00:00, so it is "over" for this list from one minute past midnight. The map shows it until the end of the day.
- H1 and H2: Saturday 10:00, one event today without a time: the count says 1, the list is empty, the map shows the event.
- Nobody is sent to a wrong place; an event is only missed.
- Fix: compare the day when there is no time.

### m3 - Two smaller findings of round 14 are live now as well
CONFIRMED, INTRODUCED against 640a5e8 by the same deploy. The same probe on both versions:
- Round 14 m1: the map source is switched off for some days, switched on, and read with the button. be35fce: 3 of 7 items wait without a reason until the next weekly reading. 640a5e8: all public at once.
- Round 14 m2: a place that was missing once, while the map service gets another address, is taken for an event of the town hall (`"sources":["/a","/osm2"]`) and waits with "its source no longer lists it".
- Both need a change in `config/sources.yaml`. Fixes: see round 14.

### m4 - After 240 seconds the refresh of the places cannot open another file, and its message does not say why
CONFIRMED, PRE-EXISTING (b16ed18, before this range). `scripts/read-places.mts:21`.
- What is wrong: in the last 120 seconds before the 360-second limit the time allowed for a file is a number with a fraction. Node refuses that, so every file that is begun after 240 seconds fails at once, and so do its second and third try. The script is meant to begin new files until 300 seconds.
- Steps: the scheduled task has many days to read, or a slow connection. My run of the whole script had 34 days: `NOT refreshed (4 of 34 days of changes are still to be read: The value of "delay" is out of range. It must be an integer. Received 109070.60345700002 ...)`.
- Nothing is lost: the days that were read are kept, and a second run ended well. On 6 January there are about 7 files of some 8 seconds each, far below the limit.
- The builder's tests do not see it. Round 17 m3 already says that this limit has no test.
- Fix: round the number, and a test that begins a file after 240 seconds.

## Checklist

| Item | What I ran or read | Result |
|---|---|---|
| 1 Private stays private | W1: 9 cookies (forged, unsigned, of another party, of another child, signed with an empty key and with the admin key) x 6 addresses x 2 languages, and 8 other pages; page data included. W2: 7 re-answers, "new child" as "Ona", "  ONA ", "jose", "JOSÉ". D1: about 3,000 answers of pages, redirects, calendar files and pictures searched for every note and parent's name. Logs read | [Certain] No leak. The host does see the notes, so the search works |
| 2 Ids are public | W5: a profile id alone, with an empty, "undefined" or another family's secret. W1 with guest ids | [Certain] None proves anything |
| 3 No child data, no cookies, no location | `/hola` has no form and sets no cookie (its own test, and read). No new field in any form | [Certain] Fine. The open conflict about features 18-20 is unchanged |
| 4 Photos | `lib/image-clean.ts` and `lib/party-image.ts` unchanged; their tests pass. Pictures and films of `/hola`: no EXIF, XMP or place, only the name of the video program | [Certain] Fine |
| 5 Host and admin areas | W4: 9 doors x 4 wrong keys, also the hash from the store | [Certain] 404 everywhere. The store has only the hash |
| 6 Party storage | D1 compares every stored document after every step; `live-party.test.ts` | [Certain] The same keys and fields, also `''` against absent |
| 7 `live-party.test.ts` | `git diff` | [Certain] Empty |
| 8 Ordinary use loses nothing | W2; W3: 20 answers for one child and 15 new children at the same moment | [Certain] All 20 notes and all 18 documents are there |
| 9 Deletion | D1 with visits and daily cleanups before and after the limits | [Certain] The same as before |
| 10, 11 Features, config, steps | `git diff` of both ranges on `features config tests/steps` | [Certain] Empty |
| 12 Tests fail without their fix | See below | [Certain] Yes, for all six parts I took out |
| 13 Values in config | Read | The 100 metres (`MOVED`) and "4 events" (`SHOWN`) are constants. The first was there before, the second is layout. Not counted |
| 14 Test hooks | `lib/test-hooks.ts` unchanged, its test passes | [Certain] Fine |
| 15 AI output | The code was only moved; read, and the gate has no key | [Likely] Fine. I did not test the AI path with a probe |
| 16 Gate | See below | [Certain] Passes |
| 17 No lost updates | W3, and the adapters read: each answer, question, member, friendship and plan answer is its own document | [Certain] for answers, [Likely] for the rest |
| 18 Small phone | H1: `/hola` at 320 px, 3 languages, light and dark | [Certain] No sideways scroll, buttons at least 44 px, links at least 24, no serious axe problem. Count and noun: m1 |

**Gate on be35fce:** types fine, **471 unit tests in 31 files, 159 browser tests, all passed.** My first start of the browser part ran only 4 tests: `npm` handed on my `--trace off` as a filter. The script already has that setting, so I ran `npm run test:acceptance` again without it.

## "No change in behaviour": old and new side by side

- **D1, `round18-diff.mjs`: families.** Random visits over HTTP to the two built websites: invitations, answers, double taps, questions, host actions, pictures, families, connections, classes, plans, casals, cleanup. Halfway the two stores change places, so each version goes on with the data of the other. Every answer, page and stored document is compared. Final version, seeds 3, 5, 6 and 7: 1,823 comparisons, **0 differences**. Earlier runs with seeds 1, 2 and 4 had none either.
- **D2, `round18-editor.mjs`: daily run and editor.** A made-up feed that changes, cancels, drops, repeats, moves and fails; the review form with good and bad values. 408c4c6 against be35fce, 3 seeds of 20 days, 1,580 calls: **no difference**, except `/hola`, which 408c4c6 does not have.
- D2, 640a5e8 against be35fce: differences only after the feed moved to another address or an entry changed its category. [Likely] They all come from deaa67f: it is the only change of the daily run between the two, and 408c4c6, which has it, shows none.
- 3c63198 "only moved code": a line-by-line comparison shows only a new name (`kept` became `ourTags`). [Certain]
- The architecture test is real: I let a rule import the store, and 2 of its tests failed.

## Going back to 640a5e8
- Families: D1 lets 640a5e8 read and write what be35fce stored, and the other way round. 0 differences. [Certain]
- Events: one morning on a store of the other version, in both directions, 2 seeds: the public events are the same. After the deploy one waiting draft had another sentence as its question; after going back nothing differed. [Certain] for these cases.
- `docs/LIVE_COMMIT` has to go back as well, as ROUNDS.md says, because the script runs the code of that commit.

## The fixes for round 17
- M1 (a point that leaves the town): `round17-model.mts`, 3,000 worlds with and without moves out of the area: **0 wrong places**. [Certain]
- M2, the script's part: `round18-adopt.mts`, 4,000 worlds with many new copies: 408c4c6 shows 5,358 places wrongly, be35fce **0**; also 0 when refreshes stop half-way. Every place that went off was named. The part the script cannot do is M1 above. The known gap of about 200 metres did not come up in these worlds.
- `round17-replay.mts`: six stories with the whole script; all six end as they should, and the family records stay the same.
- Still open, by the builder's own list: round 17 m1, m2, m3 and m4. I did not count them again.

**Tests that fail without their fix** (I took the part out in a copy and ran `osm-changes.test.ts`): newest version of a point, 1 failed; border of a group, 1; `moved`, 3, and 1 in `read-places.test.ts`; `spot`, 1; `partial`, 1; choice between drawings, 1.

**The whole `morning-read.sh`, without `--live`,** with a store folder of mine and `LIVE_COMMIT` set to be35fce in a copy: the feed was read (38 events, all waiting for an editor), exit code 0, no worktree left behind. The places started from the checked-in copy of 29 November, so there were 34 days to read, and stopped with 4 to go (m4). `read-places.mts` started again on the same store took 40 seconds: `refreshed with the map of 2027-01-01`, 19 places listed. This used the town hall's public feed and OpenStreetMap's open data, as the script does every morning.

## Limits
- I did not see the live store, so I do not know which live places are marked as edited (M1).
- Netlify itself was not tested: its store, its limits and its picture service. All stores here were folders. `lib/store.ts` is unchanged in this range.
- The comparisons are random samples with at most six phones. They find a difference only where a probe goes. Before comparing, they leave out scripts, times and random identifiers; the search for notes does include the scripts.
- `/hola` was checked in Chromium only, with an emulated phone. I looked at stills of the Catalan film, not at the other two.
- `CLAUDE.md` now allows refactors of party code ("owner's decision, 2027-01-01"). I cannot check that decision; it is for Assel to confirm.

## Probes
`docs/reviews/probes/`: `round18-diff.mjs` (D1), `round18-editor.mjs` (D2), `round18-web.mjs` (W, H), `round18-moved.mts` (P1), `round18-adopt.mts` (P2). Each says at the top how to run it. Local only, made-up names.
