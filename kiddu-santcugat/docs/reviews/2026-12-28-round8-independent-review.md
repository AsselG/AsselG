**Live version (ef2ea32): SAFE TO KEEP LIVE.** I found no new privacy, allergy-note or party problem. It has no daily job, so nothing in this report runs there.
**ac2ecaa with today's config: FIX THE GATE FIRST (m1), then it is safe to deploy.** The gate failed on this commit, because of its test data and not the site. Families see no new events, and nothing gets worse than the live version. Until M1 and M2 are fixed, editors should not publish by hand unless they have just reloaded the page.
**ac2ecaa with the settings in proposal 22: FIX FIRST.** M1, M2 and M3 must be fixed before `auto_publish: true`. Each one can send a family to a cancelled event or at a wrong time.

# Independent review, round 8 (2026-12-28)

- Subject: `b55b1e9..ac2ecaa`, reviewed at ac2ecaaa4562d18baa4ea59ea18ed9ccfd9a275f. `ef2ea32..b55b1e9` was read for interactions.
- Count: **0 BLOCKER, 3 MAJOR** (1 INTRODUCED, 2 PRE-EXISTING), **9 MINOR** (4 INTRODUCED, 5 PRE-EXISTING).
- Gate on ac2ecaa, run once: typecheck clean, **204 unit tests in 23 files passed, 132 browser tests passed, 1 failed** (see m1).
- No request went to production, Netlify's API or Blobs. The town hall's two feeds were each read once; the first try only got a redirect to santcugat.cat. OpenStreetMap's data service was not contacted.
- Probes: `probes/round8-probe.mts` (P1-P10, a fake town hall) and `probes/round8-web.mjs` (W1-W5, the built site, under both configs). Last round's `round7-probe.mts` was run again too.

## What this means
[Certain] The cases reported in round 7 are fixed for events that have a feed number, and all 294 entries in today's two feeds have one.
[Certain] 200 random days with overlapping runs and editor clicks broke none of the rules I checked (P9): public exactly when the draft is published, nothing public with a cancelled title, no rejected or removed event back.
[Certain] What is left has one shape: **an editor's decision is not tied to what the source said when they decided.** The three MAJORs are three ways into that.

## MAJOR

### M1 - An editor who publishes from a page opened earlier puts the old time, or a cancelled event, on the site for good
CONFIRMED, INTRODUCED (38cdb3c). `app/api/admin/draft/route.ts:44-59`, `lib/gathering.ts:114`, `pipeline/run.ts:284-299`. **Both configs.**
- Steps: (1) An editor opens an event in the queue in the evening. (2) The town hall moves it from 11:00 to 17:00, or adds "Avís: L'acte s'anul·la!" to its text. (3) The morning job updates the draft. (4) The editor, still on the old page, presses Publish. (5) A parent opens the event.
- W1, real pages, both configs: the public page says **11:00** on the day itself and is marked as checked that same day. The feed says 17:00.
- W2, both configs: the cancelled event is public. The editor never saw the notice, and publishing deletes the warning the job had added.
- Why it never corrects itself: the form writes the old time, but the draft already holds the new facts. The next run compares new with new and sees no change.
- In b55b1e9 a changed time made a second draft and the old one was withdrawn the next morning. I ran the time case there: the wrong time was gone after the next run.
- Second way (P4), possible once: the live store's November drafts have no stored facts. If an editor publishes one **before the first new run**, and its text has said "s'anul·la" since then, the first run takes that text as normal and the event stays public. [Certain] No event in today's children's feed has such a notice.
- Fix: put a mark of the version the editor saw in the form (the draft's facts and text). If the draft has changed since, do not publish: show the page again with what changed. When a draft has no stored facts, treat the first reading as a change. After the deploy, run the job once before anyone publishes.

### M2 - After a first notice, a later cancellation in the text is ignored
CONFIRMED. PRE-EXISTING behaviour that the claimed fix leaves open. `pipeline/feeds.ts:68` (the facts hold only yes or no for "mentions a change"), `pipeline/run.ts:284`. **Both configs.**
- Steps: (1) The town hall writes "Avís (28/12): canvi de lloc". The event goes to the queue, as designed. (2) The editor reads it and publishes. (3) The town hall adds "Avís (30/12): L'acte s'anul·la!". (4) The job runs. (5) A parent goes.
- P1: public on the day, no warning, nothing in the queue. Control: when the cancellation is the *first* notice, the event is taken off.
- The town hall does write this way. Today's agenda has an exhibition (number 48481) with "Avís (05/10/2026): ... es posposa" followed by "Avís (04/11/2026): L'acte d'inauguració s'anul·la!".
- The same happens when the first text only spoke about refunds ("en cas de cancel·lació...").
- Fix: keep the notice sentences themselves (or a fingerprint of them) in the facts, so any new or changed notice asks the editor again.

### M3 - A rejected or corrected event that moves to a later day comes back by itself
CONFIRMED. PRE-EXISTING, narrower than before; the claim "an editor's correction, removal or rejection is not undone" does not hold here. `pipeline/run.ts:177-185` with `:289` and `:285`. **Only with auto-publish.** With today's config the event returns to the queue without the decision.
- Steps: (1) An editor rejects an event of 5 January, or corrects its time from 11:00 to 17:00 because the feed is wrong. (2) The town hall moves it to 12 January, same number. (3) Nobody handles the queue before the 5th. (4) The jobs of 6 and 7 January run.
- P2, rejected: on 7 January it is **public** (origin "auto").
- P2, corrected: on 7 January it is public at **11:00**, without the correction.
- Cause: the kept draft still has the old day, so on the 6th it is deleted as "past", and the decision goes with it. The next run sees a new event.
- Fix: do not delete a draft that its source still lists. Judge "past" by the day the source gives now, not the day in the kept draft.

## MINOR

### m1 - The gate fails: parallel scenarios now take over each other's drafts
CONFIRMED, INTRODUCED (38cdb3c). `tests/fixtures/source-site/pages/agenda.rss` with `pipeline/run.ts:275`. No family is affected, but checklist item 16 is not met.
- The fixture gives every scenario the same event numbers (1, 2, 3). Events are now recognised by number, so scenarios of feature 17 overwrite each other's drafts.
- Feature 17 run 3 times with 2 workers: **ac2ecaa 6 of 12 failed; b55b1e9 12 of 12 passed.** Run once on its own with 4 workers: 2 of 4 failed ("Expected: 2, Received: 0" and a draft that is not in the queue).
- The one failure in the full gate run was a different fault, PRE-EXISTING: `tests/steps/pipeline-helpers.ts:43` also reads half-written `.tmp` files. The site itself skips those.
- Fix: put the scenario's own mark in the fixture's numbers, and read only finished files in the helper.

### m2 - An event cancelled and then reinstated can stay locked away, also for the editor
CONFIRMED, INTRODUCED. `pipeline/run.ts:235`, `:290`; `app/api/admin/draft/route.ts:57`. Proposed settings only (two feeds).
- Steps: (1) "Taller de robots" is cancelled in both feeds. (2) The town hall lists it again in both.
- P3: it stays withdrawn. The whole-agenda feed cancelled it last, but that feed skips titles without the family words, so it never takes the cancellation back. The editor gets "It comes back by itself", which is not true.
- Families miss an event; nobody is sent to a wrong one.
- Fix: look for "listed again" in the whole feed, before the word filter, and let an editor publish after confirming.

### m3 - Two entries with the same title, time and place are merged for good
CONFIRMED, INTRODUCED. `pipeline/run.ts:273-286`. P5: one of them moves to 17:00, and the 11:00 one disappears from the site. If an editor publishes it, the next run takes it off again.
- Today's feeds have no such pair. Fix: when two numbers of one draft differ, split them.

### m4 - The new number pin is 36 pixels, under the 44 of checklist 18
CONFIRMED, INTRODUCED. `app/globals.css:173`. W4 measured 36 x 36 at 320 px; the older pins are 30. In the first view with the real agenda, several number pins overlap. The list below the map shows everything.
- Fix: a larger invisible tap area.

### m5 - An event the editor published stays public when its source is switched off
CONFIRMED, PRE-EXISTING. `pipeline/run.ts:313` (only events that published themselves). P8: the cancelled "Circ" stays. With today's config, every public event is of this kind.
- `docs/ADMIN.md` says this only covers events that published themselves, so it looks like a choice. The general claim "events of a switched-off source go to the editor" is not true. I rank it MINOR because the owner has to switch the source off, but a cancelled event would stay public.
- Fix: send these to the queue too, or list them on the dashboard.

### m6 - A day corrected to a later one: the event disappears before it takes place
CONFIRMED, PRE-EXISTING. `pipeline/run.ts:163-170`. P6: an editor corrects 5 January to the 7th; on the 6th it is withdrawn, because the feed counts it as past.
- Fix: for a corrected day, compare with the day the source gives.

### m7 - Some words for "cancelled" are not recognised
CONFIRMED in code; PLAUSIBLE that the town hall uses them. PRE-EXISTING. `pipeline/feeds.ts:61`. P7: "CANCEŀLAT" written with the old single letter "ŀ", "desconvocat", "no es farà", "queda sense efecte", "cancelled".
- In a title the parent can still read it; in the text only the editor or the link would show it. Fix: add them.

### m8 - A plan can still be made for an event that is over
CONFIRMED, PRE-EXISTING. `app/[lang]/plan/new/page.tsx:27`, `app/api/plans/route.ts:20`. W3: event of 29 December, form opened on the 30th from its old address: it proposes 30 December at 10:00 and accepts it.
- The event page hides the button, and the plan shows "The event itself: Tue 29 Dec". Fix: say the event is over, and refuse it on the server.

### m9 - One protection has no test
CONFIRMED, PRE-EXISTING as a gap in the round 7 fix. `lib/gathering.ts:80`. With "only change a public item if it is unchanged since it was read" switched off, all 40 tests I ran still pass.
- Fix: a test where the public item changes during a run but its draft does not.

## What the commits claim
| Claim | Result |
|---|---|
| Recognised by number, else title, time and place | [Certain] True. See m3 |
| Cancelled in the title: off at once, however many; only that page takes it back | [Certain] True (R1-R3). See m2, m7 |
| Mentioned in the text or place: off and to the editor | [Certain] True for the first notice only: M2 |
| Several days: can be withdrawn until its end | [Certain] True (R5) |
| Correction, removal, rejection not undone, also during a run | [Certain] True for a new title and for clicks during a run (R6, P9). Not in M3 |
| A corrected event whose day, time or place changes goes to the editor | [Certain] True, except from an old page: M1 |
| Events of a switched-off source go to the editor | [Certain] Only those that published themselves: m5 |
| A plan starts from the event's day and time, also on the server | [Certain] True. Exception: m8 |
| A plan and the event's link say when it is no longer listed | [Certain] True in three languages (W4) |
| Unreadable hours show "not specified" | [Certain] True (R11) |
| Map copy used when robots.txt is refused | [Certain] True (R10, 19 places) |
| One numbered pin until zoomed in | [Certain] True: 9 number pins became 59 single pins after one tap |
| ac2ecaa: an item published while a run reads is kept; a missing one is put back | [Certain] True, and both tests fail without the change |

## Checklist
| Item | What I ran or read | Result |
|---|---|---|
| 1 Private stays private | Diff | [Certain] Fine. No party page or route changed. The plan page reads the event only after the check of who may see the plan |
| 2 Ids are public | Diff | [Certain] Not touched |
| 3 No child data, cookies, location | Diff | [Certain] No new field or cookie. The conflict with features 18-20 still waits for Assel |
| 4 Photos | Not touched | Gate only |
| 5 Host and admin areas | Diff | [Certain] The changed admin route still checks the key first. The job's key check is unchanged since round 7, which tested it |
| 6 Party storage | P10 and R12: party, plan, group, profile and secret documents before and after runs | [Certain] Identical. The job writes only `draft:`, `run:`, `page:` and `catalogue:items` |
| 7 live-party.test.ts | `git diff ef2ea32..ac2ecaa` | [Certain] Empty; passes |
| 8 Ordinary use loses nothing | Diff | [Certain] No answer code changed. Round 6 N2-N4 stay open |
| 9 Deletion promises | Diff | [Certain] Not touched in this range |
| 10 features and config | `git diff ef2ea32..ac2ecaa` | [Certain] Empty |
| 11 Steps not weakened | `git diff b55b1e9..ac2ecaa -- tests/steps` | [Certain] Empty |
| 12 Failing test first | See below | [Certain] 14 of 15 parts and all 3 plan tests fail without their fix; m9 is the exception |
| 13 Values from config | Diff | The feed guard and the two distances now read config, with defaults in code. New fixed values: zoom 16 (`lib/spread.ts:4`) and 60 days of an event (`lib/filters.ts`). Propose them to Assel |
| 14 Test hooks | Diff | [Certain] `lib/test-hooks.ts` unchanged |
| 15 AI output | Diff | [Certain] The hosted job never calls a model |
| 16 Gate | See the top | **Not met: 1 failed.** See m1 |
| 17 No lost updates | P9, tests | [Certain] The job writes only what is unchanged since it read it. The editor's form does not check: M1 |
| 18 Phone | W4 at 320 px: plan, "no longer listed" and home page in ca (dark), es, en; screenshots | [Certain] No sideways scroll, no serious axe problem, buttons 44 px or more, texts in three languages. Exception: m4 |

### Fixes I reverted to see their tests fail
Unit tests, one part at a time, in separate copies: cancelled before the guard; only that page takes it back; notice in the text; until its end; the feed number; asking after a move; drafts written only if unchanged; items read first (ac2ecaa); a missing item put back (ac2ecaa); reject removes the item; only published drafts are public; switched-off source; residents-only places; copy when refused; items written only if unchanged (**did not fail**, m9).
Browser tests: the plan form, plan route, plan page and "no longer listed" page together; all 3 tests in `tests/ux/plan.spec.ts` failed.
Not reverted: number pins, unreadable hours, and the config lines.

## Limits of this review
- Only Chromium was used, and map tiles were blocked here, so pins were seen on an empty background.
- I did not time the job on Netlify or run it against Blobs. The store's conditional writes were read and tested on files only.
- What the live store holds comes from the brief; I did not check it.
- When `include_demo_data` becomes false, existing plans for example events and places will say "no longer listed by its official source". [Certain] from the code. It may surprise families who have such a plan.
