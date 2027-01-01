# Independent review, round 19: `be35fce..0c6b88e`, reviewed at 0c6b88e (1 January 2027)

**0c6b88e: SAFE TO DEPLOY. Going back to be35fce with data that 0c6b88e has written: SAFE.**

- Count: **0 BLOCKER, 2 MAJOR, 3 MINOR.** Both MAJORs are PRE-EXISTING: be35fce does the same, so deploying makes neither worse. The three MINORs are INTRODUCED.
- By the stop rule the range is **not cleared**. The fixes for round 18 M1 and M2 work in the cases their tests describe, and each leaves one way around it.
- Neither MAJOR happens by itself. Until they are fixed:
  - after a deploy that changes the feed's address, update `docs/LIVE_COMMIT` the same day, and do not trust the site to notice an address that fails (M2);
  - after a new `data/osm-extract.json`, do not publish a place from "Taken off by the source" before the next refresh (M1).
- Families' data: none of the party, community, store, session or API code is in this range, and the probes found no leak and no loss. [Certain] for what they did.

Nothing was sent to the live website, Netlify or the live store. "Old" is be35fce, "new" is 0c6b88e.

## MAJOR

### M1 - A moved place published between the two refreshes stays at its OLD position, and nobody is asked
CONFIRMED, PRE-EXISTING (the rest of round 18 M1).

- What is wrong: a place that moved is first taken off, and only the next refresh, about 6 days later, brings its new position. In between, its review page knows only the old position, so it shows no difference (`lib/contexts/gathering/domain/differences.ts:68-76`). When the editor publishes it then, the next refresh stores the new position but only renews the "checked" date: `pipeline/gather/reconcile.ts:70-77` asks about an edited draft only when its source has `facts`, and places have none. The map copy forgets its "moved" mark at the same time (`scripts/osm/copy.ts:90`), so no later refresh catches it.
- This breaks the claim "the editor has to choose before it can be published".
- Steps:
  1. The owner deploys a new copy of the map in which a place moved more than about 100 metres.
  2. The refresh takes it off and says "(moved on the map: check its position)".
  3. Within 6 days the editor opens it under "Taken off by the source", sees no difference, ticks "it does take place" and presses Publish. The editor knows the library exists, so this is a natural thing to do.
  4. A parent follows the map to the old address, which says "checked" with a recent date.
- `round19-between.mts`, the real refresh script, a library 2 km further south:
  - 6 January, its page: `status withdrawn, questions [], differences []`. Publish with the tick: `published; families: PUBLIC at 41.469372`.
  - 12, 18 and 24 January: `families: PUBLIC at 41.469372, checked 2027-01-24`, `questions [], waiting in all: 0`. The map has 41.451372.
  - Old: the same. New is a little better: whoever happens to open the page again sees "2.0 km from the draft's point".
- [Likely] Rare. It does not touch the refresh of 6 January, as long as no new copy of the map is deployed.
- Fix: when the map says a published place is somewhere else than the draft, and not where it said so at the editor's decision, take it off and ask. Smaller: give the draft the new position already at the first refresh, so that its page shows both at once. In `docs/ADMIN.md`: do not publish it before the next refresh.

### M2 - The clock for an unread feed address starts again at every change, so a cancelled event can stay public without end
CONFIRMED, PRE-EXISTING (the rest of round 18 M2).

- What is wrong: `pipeline/gather/sweep.ts:23` writes today's date each time the address of an event's feed changes, also when the address before it was never read. `askAboutUnread` (`sweep.ts:115`) counts from that date.
- Steps, the worse case (C2):
  1. The town hall closes the old address. The owner puts the new one in `config/sources.yaml` and deploys, but forgets `docs/LIVE_COMMIT`.
  2. Every night the site tries the new address and is refused, as always. Every morning the script, still with the old settings, tries the old address and fails. Each gives all events its own address, with a new date.
  3. The town hall cancels an event. A parent goes.
- Steps, the other case (C): the owner repairs a wrong address with another wrong one, day after day.
- `round19-moved-feed.mts`:
  - C2: `Jan 12, 8 days without a reading: PUBLIC 2027-01-20T11:00 ... moved=["2027-01-12"] []`
  - C: after six days of wrong addresses `PUBLIC`, no question.
  - C3, one wrong address left alone: `not public | pending unread=true`. That is the fixed case, and it works.
  - Old: public in all three.
- It is not invisible: the dashboard shows an error and the morning script says FAILED every day. Round 18 rated the same harm, with the same warnings, as MAJOR.
- Fix: when an event gets another address and the one before was never read, keep the earlier date. That repairs both cases.
- Also, `docs/ADMIN.md:50-52` says the events stay "one more day" after the first FAILED. When nobody presses the button after the deploy it is almost two: the first try is at 04:23 the next morning, and they go off at 04:23 two days after that.

## MINOR

### m1 - A good new address, read every morning, still takes some correct events off, with a wrong reason
CONFIRMED, INTRODUCED. `pipeline/gather/sweep.ts:53-56, 60-67, 115`.

- What is wrong: the mark "new address" is removed when the feed lists the event, or when `withdrawMissing` asks about it. It skips two kinds of events, which keep the mark, and after two days the new rule takes them for unread:
  - A: the feed had dropped it, and the editor checked and published it;
  - B: the editor corrected it to a later day, and the feed dropped it after its own day.
- This breaks the claim "a new address that is read in time takes nothing off".
- Steps: an editor made one of those decisions. The owner then changes the address of the feed; it works and is read every morning.
- `round19-moved-feed.mts`, A: `feed ok`, `Jan 08: PUBLIC`, then `Jan 09: not public | pending unread=true ... "its source is no longer read, so nobody would notice a change or a cancellation"`, while that morning's feed was `unchanged`. B: the same on the third morning. Old: both stay public.
- Refused and withdrawn events the feed no longer lists get the same untrue red notice on their page (seen in a random run of `round18-editor.mjs`).
- Nobody is sent to a wrong place: a correct event is missing until the editor publishes it again. It happens once per event.
- Fix: after the new address has been read well, remove the mark from every event that has it, whether or not the feed lists it.

### m2 - A place whose "place name" the editor corrected asks for a choice at every later publication
CONFIRMED, INTRODUCED. `pipeline/gather/read-feed.ts:13-14`, `lib/contexts/gathering/domain/differences.ts:56`.

- What is wrong: the comment says that the name on the map is not compared, but the map's `placeName` is, as for events.
- Steps: an editor changes the place name of a playground, and later wants to change only its price.
- F: `only the price changed {"kind":"refused","why":"choose"}`, with the map at the same point. Old: `published`.
- "The source now" then also replaces the address, and empties it when the map has none (E: `address (none)` after the editor had typed "Carrer Vell, 1"). After a real move that is right. Here it loses what the editor typed, and the page does not say so.
- Fix: for places compare only the point, and show the name as information.

### m3 - Nothing tests that an old review page is refused after only the map position changed
CONFIRMED, INTRODUCED. `lib/contexts/gathering/domain/draft.ts:76`.

- The code is right: with another position in `says`, the new version gives another value and refuses the old page; the old version does not.
- I put `s.facts ?? s.says` back to `s.facts` and ran the four test files nearest to it: **201 passed**. `ROUNDS.md` says that each fix taken out again is caught by a test; this one is not.
- Fix: a test that opens the page, lets the map move the place, and presses Publish.

## Checklist

| Item | What I ran or read | Result |
|---|---|---|
| 1 Private stays private | `round18-web.mjs` on the new build: 9 cookies x 6 addresses x 2 languages and 8 other pages; 7 re-answers and "new child" variants; logs. `round18-diff.mjs`: 666 answers searched for notes and names | [Certain] No leak in these. The host does see the notes, so the search works |
| 2 Ids are public | W5: a profile id alone, with an empty, "undefined" or another family's secret | [Certain] None proves anything |
| 3 No child data, cookies, location | Diff read: no new form or field. `/hola` changed two lines | [Certain] Fine. The open conflict about features 18-20 is unchanged |
| 4 Photos | `git diff` on the picture code: empty; its tests pass in the gate | [Certain] Unchanged |
| 5 Host and admin areas | W4: 9 doors x 4 wrong keys | [Certain] 404 everywhere; the key is not in the store |
| 6 Party storage | `git diff` on party, store, session and API code: empty; `round18-diff.mjs` compares every stored document | [Certain] Unchanged |
| 7 `live-party.test.ts` | `git diff` | [Certain] Empty |
| 8 Ordinary use loses nothing | W2, and W3: 20 answers for one child and 15 new children at once | [Certain] All 20 notes and 18 documents are there |
| 9 Deletion | `lib/cleanup.ts` and party code unchanged; its tests pass | [Certain] Unchanged |
| 10, 11 Features, config, steps | `git diff` on `features config tests/steps` | [Certain] Empty |
| 12 Tests fail without their fix | See below | 10 of the 11 parts I took out are caught. The other is m3 |
| 13 Values in config | Read | `new_address_days` can be set, but is not in `config/site.yaml`; its 1 is in `pipeline/run.ts:41`. The 50 metres (`SAME_PLACE_KM`) are a constant beside the older `SAME_POINT_KM`. Not counted; for Assel, because only Assel changes `config/` |
| 14 Test hooks | `lib/test-hooks.ts` unchanged, its test passes | [Certain] Fine |
| 15 AI output | AI code unchanged. Read: a web page still cannot answer the question "no longer read" | [Likely] Fine. Not tested with a probe |
| 16 Gate | See below | [Certain] Passes |
| 17 No lost updates | W3. The run still writes one document per draft and leaves alone what an editor changed meanwhile | [Certain] for answers, [Likely] for drafts |
| 18 Small phone | W, H1: `/hola` at 320 px, 3 languages, light and dark, one event today without a time | [Certain] "1 cosa", "1 cosa", "1 thing"; the event is in the list; no sideways scroll, no serious axe problem |

**Gate on 0c6b88e, run once:** types fine, **481 unit tests in 31 files, 159 browser tests, all passed.**

**Tests that fail without their fix.** Each part was taken out in a copy of its own, and the nearest tests were run:

| Part taken out | Failed |
|---|---|
| the position of a place is kept | 2 |
| 50 metres for places | 1 (the one of 130 metres) |
| an address that is never read | 2 |
| a full day, not the first try | 2 |
| still unread after a repair | 1 |
| places are never in the feed | 1 |
| the map answers "no longer read" | 1 |
| today's events without a time | 1 |
| one thing, two things | 1 |
| the rounded time limit | 1 |
| an old page after a map change | **0** (m3) |

## The other claims
- "No change in which events and places are public while the sources and the map stay as they are": `round18-editor.mjs`, old and new side by side, the feed at one address, seeds 2 and 3 of 13 days, 669 calls. **The only differences were "1 coses" against "1 cosa" on `/hola`.** For this I changed the probe in a copy: no change of address, and the `moved` mark not compared. [Certain] for these runs.
- "The map is never taken for the feed of the town": read, and both new tests fail without it. [Certain]
- "The refresh can begin a file in the last two minutes of its time limit": its test fails without the rounding. [Certain]
- A moved place, published after the second refresh: refused without a choice, then public at the new position (E). [Certain]

## The deploy and going back
- Families: `round18-diff.mjs`, seed 11, 396 comparisons, with the two stores changing places halfway: **0 differences.** [Certain]
- Events and places: `round19-swap.mts` tells one story of twelve steps (cancelled, moved, an address that fails for three mornings, then works) with six orders of versions. At every step each mixed order shows the same public items and the same waiting drafts as either "all old" or "all new"; no errors, and no third result. `round18-editor.mjs` with `UPGRADE=1`, 2 seeds, both directions: the same public items and the same drafts. [Certain] for these cases.
- After going back the old faults of round 18 are back too: a moved place is published at its old position without a question.
- `docs/LIVE_COMMIT` has to change with every deploy and every return. Here it still says be35fce, which is right until the deploy. If it is forgotten, the morning script runs be35fce and the fix for moved places does nothing.

## Limits
- I did not see the live store, so I do not know how many live events are of the kinds in m1, or whether a live place has a corrected name (m2).
- Netlify itself was not tested. All stores were folders.
- I did not run the whole `morning-read.sh` by hand. The gate tests it, and my probe runs its refresh script with made-up change files.
- The comparisons are random samples. With a change of address, old and new differ on purpose; I read the first differences of one such run, not all 41.
- Round 14 m3 to m7 and round 17 m1 to m4 are still open by the builder's list. I did not count them again.

## Probes
In `docs/reviews/probes/`: `round19-moved-feed.mts` (A to F), `round19-between.mts` (M1 with the real script), `round19-swap.mts` (deploy and going back). Each says at the top how to run it. Local only, made-up names.
