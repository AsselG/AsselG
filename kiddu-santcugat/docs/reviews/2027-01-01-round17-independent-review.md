**Live website (d3d274c): SAFE TO KEEP LIVE.** The range changes no website code, no party code and no storage code.
**Morning script: it may keep running every day as it is, including the refresh of the places on 6 January.** Two MAJORs are open. Both are older than this range and need very unusual map edits. They are MAJOR because the brief says so for a wrong place "however rare the trigger". Switching the refresh off would be worse: then every removed place would stay public.
**One thing to avoid:** do not deploy a new `data/osm-extract.json` before the refresh of 6 January has succeeded (m4).

# Independent review, round 17 (2027-01-01)

- Subject: `b16ed18..408c4c6`, reviewed at 408c4c6, together with the pipeline of the live version d3d274c.
- Count: **0 BLOCKER, 2 MAJOR, 4 MINOR.** INTRODUCED: m1, m3. PRE-EXISTING: M1, M2, m2, m4.
- Gate on 408c4c6, once, no extra arguments: exit 0, typecheck clean, **369 unit tests in 25 files and 155 browser tests passed, 0 failed**.
- The fixes for round 16 work in the normal cases. Four claims have gaps: the distance check (M1, M2), "every place that goes off is named" (m2), and the time limit has no test (m3).
- No request went to production, Netlify's API or Blobs. Every run of the scripts used a local store. Outside requests: two change files (5206 and 5223) once, `state.txt`, one local run of `morning-read.sh` (two more change files, and the town hall's feed once).
- Probes in `probes/`: `round17-model.mts` (random edits with positions), `round17-logic.mts` (single cases), `round17-replay.mts` (the real `read-places.mts` with the live pipeline).

## What the claims are worth

| Claim | Result |
|---|---|
| Same name counts only on the same spot | True inside the area of the copy. Gap outside it: M1 |
| A point that moved far is not the same place | True for points, with the same gap (M1). Not true for outlines (M2) |
| A new copy does not forget what happened since its date | True. One gap before the first refresh: m4 |
| Days that were read are kept when a file fails or time is up | True |
| No edit numbers are stored | True |
| Every place that goes off is named | Not always: m2 |

## BLOCKER
None.

## MAJOR

### M1 - A point that leaves our area on the day it was also edited inside it keeps its old position
CONFIRMED. PRE-EXISTING: b16ed18 gives the same wrong result. It is a hole in the new check. `scripts/osm-changes.ts:95-100` (line 97), used at lines 78, 81 and 140.

The reader remembers a point when it is inside our area. When a later version in the same file is outside the area, the reader skips that version and does not forget the older one. So the script believes the point is still at the old spot. "Our area" is the box around all known places plus about 100 metres.

- Steps:
  1. A map volunteer takes the library tags off the building and draws the library as a point in it.
  2. The same day, somebody moves that point to an address outside the box.
  3. On 6 January the scheduled session runs `scripts/morning-read.sh --live`.
  4. A parent opens the library, sees "checked 6 January", and goes to the old building.
- Real script, live pipeline (`round17-replay.mts`, B): `Biblioteca Central Gabriel Ferrater: PUBLIC at 41.469372, checked 2027-01-06`, with `"removedFromMap":[]`. The same move inside the area (replay A) works: off, and named.
- Random edits (`round17-model.mts`, 4000 worlds each):
  - moves inside the area: **0** wrong places (the version before this range: 2175);
  - moves that can also leave the area: **47** wrong places;
  - with a trial fix in a scratch copy: **0**.
- [Certain] The behaviour. [Certain] Daily files do hold several versions of one point: 31,692 repeats in file 5206. [Likely] Extremely rare: no place in today's copy is a point, and there is one library. Without the rule in the brief I would call it MINOR.
- Fix: when a newer version of a remembered point is outside the area, forget the point. Add tests for P1 and P2 of `round17-logic.mts`.

### M2 - An outline that was moved far away stays public at its old position, also after a new copy of the map
CONFIRMED. PRE-EXISTING. `scripts/osm-changes.ts:172-183` (`adoptIds`), and `pipeline/run.ts`, the line with `lastChecked: v.item.lastChecked` (also in the live version).

The new distance check is only for points. When somebody moves the corners of an outline, the outline itself is not in the change file, so the refresh sees nothing. The comment at the top of the script says that moved outlines "come with a new copy". For a place an editor published they do not: the new copy is matched by number only, and the pipeline then updates only the "checked" date. All 19 public places were published by an editor.

- Steps:
  1. A volunteer moves the outline of a place to its new location, instead of drawing a new one.
  2. The owner makes a new copy of the map and deploys it.
  3. The next refresh runs. A parent goes to the old position.
- Real script (`round17-replay.mts`, E), a new copy with the library 2 km away under the same number: `PUBLIC at 41.469372, checked 2027-01-12`, and nothing is named.
- [Certain] The behaviour. [Likely] Rare: for a building, volunteers normally move the tags, and that case now works. It is more likely for a named playground that is rebuilt in another corner of a park.
- This has the same cause as round 16 m2, which waits for the party. Round 16 looked at names and hours only, not at position.
- Fix, in `scripts/`, without a deploy: when a new copy has a known number more than about 100 metres from where it was, take the place off for that refresh and name it. At the next refresh it then waits in the queue. Check that it waits with the new position: in replay F, a place that had gone off did. Until then, correct the comment and add "position" to the sentence in `ADMIN.md`.

## MINOR

### m1 - A place that was drawn again over corners that already existed goes off and is not followed
CONFIRMED. INTRODUCED: b16ed18 kept it. `scripts/osm-changes.ts:78-79`.

A change file holds only corners that changed. If a volunteer deletes an outline and draws it again over the same corners, the file does not say where the new one is. The script drops it.
- Steps: a volunteer does this with a park. The refresh runs.
- `round17-logic.mts`, P3: 408c4c6 shows `[]`, b16ed18 shows `way/1` under its new outline. An edit of the new outline the next day does not bring it back, because its number was not remembered (`near: null`).
- The place is named, and nobody goes to a wrong place, so this is the safe side. `ROUNDS.md` says so. But `ADMIN.md` says a place that is drawn again "waits in the queue". Here it does not, until a new copy of the map brings it as a new place.
- The common case works: a group around the old outline, and Parc de Can Bernet in the real file 5206.
- Fix: print the number of the new drawing beside the name ("perhaps drawn again as ..."), so the editor can look. Correct the sentence in `ADMIN.md`.

### m2 - "Every place that goes off is named, whatever the reason" is not true
CONFIRMED. The behaviour is PRE-EXISTING; the claim is new (`docs/ADMIN.md`, `scripts/read-places.mts:46-49`).

The names come from comparing two copies of the map, not from what left the site.
- Closed to the public: a volunteer sets `access=private` on a playground. Replay C: `"removedFromMap":[]`, `"takenOff":1`. It goes off, correctly, and nobody is told which one.
- Two mornings: a playground is removed, and a file cannot be read. Replay D: on 6 January it is named although it is still public. On 7 January it goes off with `"removedFromMap":[]`, `"takenOff":1`.
- A family sees the right thing. The editor may miss that a place went off.
- Fix: list the public places before and after the pipeline runs, and name the difference. Keep the map's own list as a second one.

### m3 - The total time limit for one file has no test
CONFIRMED. INTRODUCED. `scripts/read-places.mts:21,26`.
- I took out both parts of the limit (`LAST`) and ran both test files: 35 of 35 still passed. CLAUDE.md asks for a test with every fix.
- By reading, the limit is right: a file stops at 360 seconds at the latest, and the script is stopped at 420.
- Fix: one test with a slow file, which expects that the days before it are saved.

### m4 - A new copy of the map that is deployed before the first refresh is ignored for good
CONFIRMED. PRE-EXISTING. `scripts/osm-changes.ts:185-187`.

The copy in the live store does not yet say which checked-in copy it came from. `startFrom` then assumes the one that is checked in now.
- Steps: the owner deploys a new `osm-extract.json` before 6 January, and puts that commit in `LIVE_COMMIT`. The refresh runs.
- `round17-logic.mts`, P5: the new playground is missing in this refresh and in the next one. Nothing is said about it.
- After a successful refresh on 6 January this cannot happen any more.
- Fix: nothing to build if no new copy is deployed before then. Otherwise, treat a missing `from` as the known copy of 2026-11-29.

## Checklist: what I checked and found fine
- **1, 2, 5 Privacy and keys.** Empty diff for `app`, `lib`, `components`, `pipeline`, `netlify` and `data`. The output holds names of places and counts. The copy written by the real run has no edit numbers and no contributor fields.
- **3, 4 Child data, cookies, photos.** Not touched.
- **6 Party storage.** Unchanged. Made-up `party:`, `partyans:`, `partyq:` and `plan:` records had the same fingerprint after every replay. The scripts wrote only `draft`, `run`, `page`, `catalogue` and `osmcopy`.
- **7 `live-party.test.ts`.** Empty diff.
- **8, 9 Ordinary use, deletion.** Not touched.
- **10, 11 `features`, `config`, steps.** Empty diff.
- **12 Tests fail without the fix.** I took out eleven parts, each in its own copy, and ran `osm-changes.test.ts` and `read-places.test.ts` (35 tests). Failed tests for each:

  | Part taken out | Failed |
  |---|---|
  | distance for the same name | 4 |
  | distance for a point that moved | 1 |
  | borders of a group | 4 |
  | earlier numbers in a new copy | 1 |
  | watching what a new copy does not have | 2 |
  | recognising a new copy by its content | 1 |
  | ignoring an older copy | 1 |
  | keeping days before a broken file | 3 |
  | naming against what was shown before | 1 |
  | no edit number (I put one back) | 1 |
  | total time limit | **0** (m3) |
- **13 Values from config.** The watching time comes from config. The 30 and 100 metres are constants in the script. The 100 metres is new and decides what families see, so it is close to a behaviour value. Assel may want it in `config/`.
- **14 Test hooks.** `morning-read.sh` is not changed. It clears the four variables, and without `--live` also the two Blobs variables. The `--live` guard is tested with stand-ins, and that test passed in the gate.
- **15 AI.** None.
- **16 Gate.** See above.
- **17 Lost updates.** `osmcopy:` has one writer, once a day.
- **18 Phone.** No page changed. The browser tests passed.

Also run:
- **Real change files.** File 5206 (edits of 13 December): Parc de Can Bernet is found again as its new group, with 32 corners in our town, and one playground through its old outline. All 90 places stay. File 5223: no change. About 13 seconds per file with two side by side.
- **The whole `morning-read.sh`, locally:** feed `ok`, 38 events; places `ok`, 19 listed; 31 seconds, no worktree left behind. The made-up party record was unchanged.
- **The step from the live copy.** A stored copy without `from` goes on. On 5 January nothing is due. On 6 January 7 files are read.
- **Both drawings on the map, then a new copy, then the old one removed:** the place keeps its number.

## Limits of this review
- Not run against Blobs or on Netlify. What the live store holds comes from the brief and `ROUNDS.md`.
- I read 2 of the 33 real days of the builder's rehearsal closely, not all of them. The files for January are made up.
- The random worlds do not move the corners of outlines. M2 comes from a replay.
- The time limit was read, not tried with a slow connection.
