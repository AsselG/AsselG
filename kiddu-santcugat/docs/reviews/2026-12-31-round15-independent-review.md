**Live website (d3d274c): SAFE TO KEEP LIVE.** The range changes only two settings files on the website. No page, party or storage code changed.
**Morning script: the reading of the town hall's feed may keep running every day. The refresh of the places should NOT run on 6 January as it is.** Fix M1 first, or take the line that starts `read-places.mts` out of `scripts/morning-read.sh` until then. Waiting costs little: the places were checked on 31 December, families see "may be out of date" only after 30 days, and they are hidden only after 90.

# Independent review, round 15 (2026-12-31)

- Subject: `deaa67f..357ac97`, reviewed at 357ac97. The live version d3d274c was read as well, because the script runs its pipeline.
- Count: **0 BLOCKER, 1 MAJOR, 6 MINOR** (5 INTRODUCED, 1 PRE-EXISTING). The MAJOR is INTRODUCED.
- Gate on 357ac97, once, no extra arguments: exit 0, typecheck clean, **345 unit tests in 24 files and 155 browser tests passed, 0 failed**.
- No request went to production, Netlify's API or Blobs. `KIDDU_STORE_DIR` was a local folder in every run of the three scripts, and a small shim refused every host except the map files and the town hall. Outside requests: `state.txt` and three change files (5221 to 5223) once, robots.txt and the feed once. Everything else used these saved files or made-up ones.
- Probes: `probes/round15-logic.mts` (S1-S9, the change logic alone) and `probes/round15-replay.mts` (the real `read-places.mts` with the live pipeline, on 6, 7 and 12 January).

## BLOCKER
None.

## MAJOR

### M1 - A place that is drawn again and then removed in the same week stays public for good, as "checked today"
CONFIRMED, INTRODUCED (da34f17). `scripts/osm-changes.ts:76-84`.

When a known place is removed, the script looks for a new drawing of it in all the days it is reading. It never asks whether that new drawing still exists at the end of those days. The place then follows an object that is already gone. The removal is in files that are never read again, so no later refresh finds it.

- Steps:
  1. On day 1 a map volunteer deletes the outline of a playground and draws it again as a group (as happened to three real places in December).
  2. On day 3 a volunteer removes the new drawing, because the playground is closed. Or they mark it `disused:leisure`.
  3. On 6 January the scheduled session runs `scripts/morning-read.sh`.
  4. A parent opens the place, reads "Last checked 6 January", and goes.
- Real script (`round15-replay.mts`), with a second playground that is only removed as the control:
  `"removedFromMap":["Tirolina del Parc Central"] ... "public":18,"checkedToday":18`
  `Plaça del Baixador: PUBLIC, checked 2027-01-06; Tirolina del Parc Central: off`
- S1: still there a week later. S3: the same with `disused:leisure`. S4: when the removal comes in the *next* refresh, it works.
- [Certain] The behaviour. [Likely] It is rare: both edits must fall in one refresh, normally 6 or 7 days. After failed mornings the window grows, up to 75 days. The first live refresh read 33 days.
- **Not checked:** whether this already happened to one of the three places that were redrawn in December. I downloaded only three days, and they do not show it. Look up their new drawings once on openstreetmap.org.
- Fix: for each candidate, work out its last state over all the days: removed, or no longer that kind of place, means it is not a new drawing. The reader must remember removals of objects it does not know yet, or do a second pass for the chosen candidate. Add a test with S1 and S3. For a family, taking the place off is the safe side.

## MINOR

### m1 - A new copy of the map is ignored, so new playgrounds never arrive
CONFIRMED, INTRODUCED. `scripts/read-places.mts:39` takes the copy in the store when its date is the same or newer. The store copy is renewed every 6 days. A copy from `scripts/osm_extract.py` carries the date of the last edit in a monthly release, so it is nearly always older.
- Steps: the owner follows `docs/ADMIN.md` ("New playgrounds come in with a new copy ... then a deploy") and deploys. The next refresh runs.
- Replay: a new copy with "Parc Nou de Prova" gives `"new":0`, and the place is `off`. The output says "refreshed" and nothing warns.
- [Certain] This is also the only documented cure for m3, for moved outlines and for a place stuck by M1. So none of them heal.
- Fix: remember which built copy the store copy came from. When the built one is another one, start from it and apply the changes since its date. `adoptIds` already keeps the numbers.

### m2 - "It is tried again tomorrow" is not true after the guard against mass removal
CONFIRMED, INTRODUCED (the message and the waiting rule; the date is written by older code). `scripts/read-places.mts:35,51,58` and `pipeline/run.ts:448` (live: line 424). The pipeline stores today's date for the source even when it reports the error.
- Steps: more than half of the places are missing in one refresh, for example after vandalism on the map.
- Replay: 6 January `NOT refreshed (16 of 19 are suddenly missing; nothing was taken off) ... tried again tomorrow`. 7 January `PLACES: fresh, read on 2027-01-06`, exit 0.
- Nothing wrong is shown to families, but for 6 days the script says the places are fresh.
- Fix: do not store the date when the source ended in an error, or let the script decide by the date of its own copy.

### m3 - A real place disappears when its playground is redrawn without a name, or restored a week later
CONFIRMED, INTRODUCED. `scripts/osm-changes.ts:65,83-84`.
- Redrawn: a volunteer deletes an unnamed playground and draws it again in the same edit. With the real copy, **10 of the 19 places** depend on one such playground (S6, for example "Plaça de l'U d'Octubre"). The line only says "a playground without a name".
- Restored: a playground deleted by mistake and restored after the refresh does not come back (S5), because the script stops following it.
- Nobody goes to a wrong place; a good one is missing, and m1 blocks the cure.
- Fix: keep following removed objects for some months. For an unnamed playground, accept a new one in the same edit, or ask the editor instead of removing silently. Name the affected place in the output.

### m4 - The map link of a redrawn place goes to the old drawing
CONFIRMED in the code and by S8, INTRODUCED. `pipeline/osm.ts:86` builds the link from the old number; the new one is only in `now`.
- Steps: a parent opens a place that was redrawn and taps the OpenStreetMap link. They land on a deleted or empty object. `docs/ADMIN.md` says every place links to its map page, which is also how the licence credit is given.
- Affects three real places today, according to `ROUNDS.md`.
- Fix: keep the old number as the key and use `now` for the link.

### m5 - The three scripts have no test, and by default they write to the live store
CONFIRMED by reading, INTRODUCED. `scripts/morning-read.sh:16-18`; `read-feed.mts`, `read-places.mts`.
- The 11 new tests cover `osm-changes.ts` and the pipeline. Nothing tests which copy is chosen (m1), the date rule (m2), the exit codes, or that a failure changes nothing. My replay covers these once.
- Steps for the risk: a developer or a future Claude session runs the script in this environment to try it. Without `KIDDU_STORE_DIR` it writes to the store that also holds the families' data.
- Fix: a test like `round15-replay.mts`, and a required word such as `--live` in the scheduled task.

### m6 - A playground marked `disused=yes` or `abandoned=yes` stays public
CONFIRMED (S7), PRE-EXISTING. `pipeline/osm.ts` never looks at these tags, and the list at `scripts/osm-changes.ts:15` drops them.
- Steps: a volunteer marks a closed playground this way and keeps `leisure=playground`. The place stays, "checked today".
- [Likely] Rare: `disused:leisure=playground` is the usual form, and that one is handled (except in M1).
- Fix: treat these tags as "not open" and keep them in the copy.

## Checklist: what I checked and found fine
- **1, 2, 5 Privacy and keys.** No change to `app`, `lib`, `components`, `pipeline` or `netlify` in the range (empty diff). The scripts print counts, event sources and names of places, never families. The stored map copy has no fields about map contributors. The key in the script is a placeholder.
- **3 Child data, cookies, location.** No new form or field.
- **4 Photos.** Not touched.
- **6 Party storage.** Unchanged. In a store with made-up `party:`, `partyans:`, `partyq:` and `plan:` records, their fingerprint was the same before and after the refresh of the places (the feed reading was not measured this way). The scripts wrote only `draft:`, `run:`, `page:`, `catalogue:items` and `osmcopy:`.
- **7 `live-party.test.ts`.** Empty diff.
- **8, 9 Ordinary use, deletion.** Not touched. No cleanup rule looks at `osmcopy:`, which holds only public map data.
- **10 `features` and `config`.** `features` is empty. `config` has two commits: 45fdff3 by Assel, and fbb353f by Claude, which the brief says she asked for explicitly. d3d274c is ff30a70 plus exactly these two files, and has the same config as 357ac97.
- **11 Steps.** Empty diff.
- **12 Tests fail without the fix.** I reverted these one at a time, each in its own copy, and ran `osm-changes.test.ts` (11 tests). One test fails for each of: following a redrawn place, refusing a cut-off file, keeping the number with a new copy, refusing an old service, dropping contributor fields, answering robots.txt. Nothing fails without the sorting by version of new drawings (`osm-changes.ts:76`), which is close to M1.
- **13 Values from config.** `refresh_days` comes from config. The script has its own numbers: one day early, 2 days, 75 days, and the time limits. They are technical limits; I do not count them as a finding.
- **14 Test hooks.** The script clears the four variables, and `lib/test-hooks.ts` refuses them when the remote store is set.
- **15 AI.** None used. `auto_publish` is still off; new events and places wait for the editor.
- **16 Gate.** See above.
- **17 Lost updates.** The scripts use the same guarded writes as the site. `osmcopy:` has one writer, once a day.
- **18 Phone.** No page changed. The browser tests for 320 px, tap targets and contrast passed.

Also run:
- **The whole `morning-read.sh`, locally, with the real files:** feed `ok`, 43 events listed; places `ok`, 19 listed; about one minute, exit 0.
- **Cancellation.** With 40 events public, I marked one parade "CANCEL·LAT" and removed another from the saved feed. The next reading took both off (`"takenOff":2`).
- **Town hall down.** `FAILED`, exit 1, nothing changed. The events stay public that day.
- **A cut-off change file.** `NOT refreshed`, exit 1, nothing changed.
- **6 January.** On 5 January nothing is due; on 6 January 7 files are read. Each download took 5 to 7 seconds here, so the limit of 420 seconds is far away. [Likely]
- **The filter words on today's feed.** 183 entries. The words let in 23 entries outside "Infantils", all plausible for families. They keep out a raffle, a talk, and "Taller per a infants i joves", which is for children but contains "joves". Assel may want to look at that word.

## Limits of this review
- Not run against Blobs or on Netlify. What the live store holds comes from the brief and `ROUNDS.md`.
- The files for 1 to 6 January do not exist yet; those days were replayed with made-up ones.
- Chromium only.
