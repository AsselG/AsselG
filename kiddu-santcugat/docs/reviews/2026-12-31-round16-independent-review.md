**Live website (d3d274c): SAFE TO KEEP LIVE.** The range changes no website code, no party code and no storage code.
**Morning script: it may keep running every day as it is, including the refresh of the places on 6 January.** One MAJOR is open (M1). It is older than this range and needs a rare map edit. Switching the refresh off would not protect a family from it: then *every* removed place would stay public, not only this kind. Fix M1 soon; it needs no deploy.

# Independent review, round 16 (2026-12-31)

- Subject: `357ac97..b16ed18`, reviewed at b16ed18, together with the pipeline of the live version d3d274c.
- Count: **0 BLOCKER, 1 MAJOR, 4 MINOR** (3 INTRODUCED, 2 PRE-EXISTING). The MAJOR is PRE-EXISTING.
- Gate on b16ed18, once, no extra arguments: exit 0, typecheck clean, **363 unit tests in 25 files and 155 browser tests passed, 0 failed**.
- The five fixes for round 15 (M1, m1, m2, m3, m5) do what they claim, apart from the gaps described below.
- No request went to production, Netlify's API or Blobs. `KIDDU_STORE_DIR` was a local folder in every run. Outside requests: `state.txt` and three change files (5221 to 5223) once, the town hall's feed (and its robots.txt) once.
- Probes, all in `probes/`: `round16-model.mts` (random map edits), `round16-logic.mts` (single cases), `round16-replay.mts` (the real `read-places.mts` with the live pipeline).

## BLOCKER
None.

## MAJOR

### M1 - A place stays public at its old spot when the same name appears somewhere else in the same edit
CONFIRMED, PRE-EXISTING (since da34f17; round 15 did not report it). `scripts/osm-changes.ts:142-143,154`.

When a known place is removed, the script accepts another object with the same name and kind if it was in the same edit. It never asks where that object is. The place keeps its old point on the map and gets a new "checked" date.

- Steps:
  1. The library moves. A map volunteer takes the library tags off the old building and puts them on the new one, 2 km away, in one edit. This is the normal way to do it.
  2. On 6 January the scheduled session runs `scripts/morning-read.sh --live`.
  3. A parent opens the library on Kiddu, reads "Last checked 6 January", and goes to the old building.
- Real script, live pipeline (`round16-replay.mts`, A), with a removed playground as the control:
  `Biblioteca Central Gabriel Ferrater: PUBLIC at 41.469372,2.088265 ... checked 2027-01-06; Tirolina del Parc Central: off`
  The output says only `"drawnAgain":1` and does not name the place.
- The same rule also fails in two more ways (`round16-logic.mts`):
  - L3: edit 5 corrects a tag of a park and also touches a park with the same name in another town. Edit 6, the same day, removes our park. It stays public, because every edit of that day counts, not only the one that removed it.
  - L2: a place that is a single point is moved. The new position is never read. No library or museum in today's copy is a point, so this waits for a future copy.
- [Certain] The behaviour. [Likely] Rare for 19 places in 6 days. It is MAJOR because the brief says so for a place that no longer exists, however rare.
- Fix: work out where the other object is, as the script already does for playgrounds, and accept a match by name only close to the old spot. If its position is not in the file, take the place off and name it, so the editor decides. Count only the edit that removed the place. For a point, compare the new position with the old one. Add tests for L1, L2 and L3. Rehearse on the real 33 days again, because Parc de Can Bernet needs the rule by name.

## MINOR

### m1 - A new copy of the map forgets what happened between its own date and today
CONFIRMED, INTRODUCED (before this range a new copy was ignored). `scripts/osm-changes.ts:163-168`.

A copy from `osm_extract.py` is some weeks older than the copy in the store. `adoptIds` carries over places that are lost, and matches only the newest drawing.
- N1, a restored place is lost again:
  1. A playground is removed on 2 January and restored on 8 January. An editor publishes it again.
  2. The owner deploys a copy made of 5 January, which does not have it.
  3. The next refresh takes it off. It is not watched and not named: replay C ends with `"removedFromMap":[]`, `"takenOff":1`.
- N2, a place drawn again twice loses its number: with drawings 50 (3 January) and 60 (8 January) and a copy of 5 January, `way/1` becomes `way/50`. The site sees a new place that waits for approval, and the approved one goes off.
- A copy with the same date as the last one is also ignored, for example after a correction of `osm_extract.py`. [Certain, by reading]
- A good place is missing; nobody goes to a wrong one.
- Fix: carry over, as watched, every place the new copy does not have. Match on earlier drawings (`before`) too. Name every place that goes off, by comparing what was shown before with what is shown now. Recognise a new copy by its content, not only by its date.

### m2 - New names, opening hours and addresses never reach a published place
CONFIRMED, PRE-EXISTING. `pipeline/run.ts`, the line with `lastChecked: v.item.lastChecked` (also in the live version).

For a place an editor published, the pipeline updates only the date and the sources. All 19 places were published by an editor.
- Steps: a volunteer adds opening hours to the library. The refresh runs. Replay B: `hours undefined checked 2027-01-06`.
- Today none of this shows a wrong time. Later it can: hours that were correct when published stay, "checked today".
- `docs/ADMIN.md` says the refresh follows "new names, new tags". That is true for the copy, not for what families see.
- Fix (website code, so after the party): update a place the editor did not change, or ask the editor. Until then, correct the sentence in `ADMIN.md`.

### m3 - Progress is lost when a file fails or the connection is slow
PLAUSIBLE (read, not run with a slow connection), INTRODUCED. `scripts/read-places.mts:17,21,26,44`; `scripts/morning-read.sh:29`.
- The limit of 300 seconds is checked only between two days. One file may take three tries of 120 seconds. So the 420-second limit can stop the script before it saves anything. Then the output is only "PLACES: see above", with nothing above.
- An error in day 20 also throws away days 1 to 19, and the next morning starts again.
- Steps: the first morning after a new copy (30 to 60 days to read), with a bad connection. A normal refresh of 7 days is far from this limit: three real files and the feed took 43 seconds in total.
- Nothing wrong is shown, and from the 7th day the dashboard shows an error.
- Fix: save the copy after each whole day, or when an error comes, and stop a file when the total time is over.

### m4 - The stored copy now holds edit numbers, although the comment says nothing about contributors is kept
CONFIRMED by reading, INTRODUCED. `scripts/osm-changes.ts:12-13,157`; the comment is at line 23.
- `near` and `lost` keep the numbers of map edits. On openstreetmap.org each number leads to the name of the person who made it. They are kept for up to `keep_decisions_days`, in the case of `near` without a limit.
- The numbers are public there, no page of Kiddu shows them, and there are no names in the store.
- Fix: keep them only for the day or two in which they are compared, or correct the comment.

## Still open from round 15
m4 (the map link goes to the old drawing) and m6 (`disused=yes`) are in the website's code and wait for a deploy after the party, as `ROUNDS.md` says. I did not count them again.

## Checklist: what I checked and found fine
- **1, 2, 5 Privacy and keys.** Empty diff for `app`, `lib`, `components`, `pipeline`, `netlify` and `data`. The new output lines hold names of places and counts only.
- **3, 4 Child data, cookies, photos.** Not touched.
- **6 Party storage.** Unchanged. Made-up `party:`, `partyans:`, `partyq:` and `plan:` records had the same fingerprint before and after the whole `morning-read.sh`, and after each replay. The scripts wrote only `draft`, `run`, `page`, `catalogue` and `osmcopy`.
- **7 `live-party.test.ts`.** Empty diff.
- **8, 9 Ordinary use, deletion.** Not touched.
- **10, 11 `features`, `config`, steps.** Empty diff.
- **12 Tests fail without the fix.** I took out nine parts, each in its own copy, and ran both test files (29 tests). Failed tests for each: forgetting a new drawing that is gone (1), seeing a removal in the same file (1), reading later days again (3), the start from a new copy (1), taking back the date after a failure (1), a playground on the same spot (3), stopping when time is up (1), reading a broken file again (1), the `--live` guard (1).
- **13 Values from config.** The watching time comes from `keep_decisions_days`, which the live version has too. The 30 metres, the 300 seconds and the 75 days are in the script. I count them as technical limits, but the 30 metres is close to a behaviour value.
- **14 Test hooks.** The script still clears the four variables. Without `--live` it also clears the two Blobs variables.
- **15 AI.** None. `auto_publish` is off; a restored place waits for the editor (replay C).
- **16 Gate.** See above.
- **17 Lost updates.** `osmcopy:` has one writer, once a day. The site never reads or writes it.
- **18 Phone.** No page changed. The browser tests passed.

Also run:
- **Random map edits.** 4000 made-up worlds, 8 days each, two refreshes, files cut into small pieces. Every place shown pointed to an object that still existed with the same kind, no object was used for two places, and no place that still existed was missing. With the round 15 fix taken out, the same probe finds 138 and 50 wrong places in 1000 worlds, so it can see this kind of mistake. It does not look at distance (M1).
- **The whole `morning-read.sh`, locally, on the three real files:** feed `ok`, 43 events listed; places `ok`, 19 listed; 43 seconds, exit 0, no worktree left behind.
- **The step from the live copy.** A stored copy without the new `from` field, as 357ac97 wrote it, goes on without a new start. On 5 January nothing is due; on 6 January 7 files are read.

## Limits of this review
- Not run against Blobs or on Netlify. What the live store holds comes from the brief and `ROUNDS.md`.
- I read 3 real days, not the 33 of the builder's rehearsal. The files for January do not exist yet; those days were made up.
- Chromium only.
