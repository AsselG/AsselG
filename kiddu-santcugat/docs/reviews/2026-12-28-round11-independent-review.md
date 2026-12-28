**Live version (ef2ea32): SAFE TO KEEP LIVE.** It has no daily job and, as the brief says, no published events. I found no new privacy, allergy-note or party problem.
**eb1c35e with today's config: NOT CLEARED, fix M1 and M2 first.** The deploy by itself shows families nothing new. The risk starts when an editor publishes an event by hand. If it must go out sooner, nobody should publish an event until both are fixed.
**eb1c35e with the settings in proposal 22: FIX FIRST.** M1 and M2. Fix M3 before anyone removes a feed or changes its address.

# Independent review, round 11 (2026-12-28)

- Subject: `17435cc..eb1c35e`, reviewed at eb1c35ebe8b93c4e1873dfc1a317f6b87af0e166. `ef2ea32..17435cc` was read for interactions, not reviewed again line by line.
- Count: **0 BLOCKER, 3 MAJOR** (1 INTRODUCED, 2 PRE-EXISTING), **2 MINOR** (1 INTRODUCED, 1 PRE-EXISTING).
- Labels compare with 17435cc. PRE-EXISTING here can still be new for families: the live version has no daily job.
- Gate on eb1c35e: typecheck clean, **279 unit tests in 23 files passed, 146 browser tests passed, 0 failed**. It was started twice: the first time I passed an argument that made Playwright run only 4 browser tests. The numbers are from the second, complete run.
- No request went to production, Netlify's API or Blobs. The town hall's two feeds were read once each and saved.
- Probes: `probes/round11-probe.mts` (R1-R9, a fake town hall) and `probes/round11-web.mjs` (W1-W6, the built site, today's config). Round 9's probe (Q1-Q12) ran again.

## What this means
[Certain] All four MAJORs of round 10 are closed for the steps it described. Most claims hold; the table below lists the exceptions.
[Certain] What is left is about what the editor is told: a cancellation warning that disappears (M1), an address change that gets no question (M2), and a page nobody reads any more shown as "The source now" (M3).
By likelihood M2 comes first: 32 of the 40 events in today's children's feed, and 198 of 254 in the whole agenda, arrive without an address. M1 needs a cancellation written as a second entry, and today's feeds have none. M3 needs a change in `config/sources.yaml`.

## MAJOR

### M1 - The warning "a second entry says cancelled" disappears when the first entry also changed
CONFIRMED, INTRODUCED (this commit adds the warning; 17435cc never gave it). **Both configs.** `pipeline/run.ts:139-140` and `:375-376`: `askEditor` removes every earlier "Check:" line, and the loop over `seconds` skips a version it has already asked about.
- Steps: (1) An editor publishes "Contes". (2) The town hall adds "CANCEL·LAT Contes", same day, time and place, leaves the first entry listed, and changes a sentence in the first entry, on the same day or later. (3) The job takes "Contes" off. (4) The editor opens the review page after the next morning's job. (5) It says only that the text is different. The editor publishes. (6) A parent goes to a cancelled event.
- W4, real pages, both changes on the same morning:
  - first morning: `"...only the text is different, the new part is marked"`, `"...a second entry with the same title, day and place says "cancelled""`
  - second morning: only `"...only the text is different, the new part is marked"`; the form and source text do not mention "cancel" anywhere
  - after Publish: public at 11:00, Plaça Barcelona. R1: still public on 5 January, the day itself.
- R1: the same when the text changes a day after the second entry, and with `auto_publish` on or off. Without a change in the first entry the warning stays (control).
- Cause: an event the editor decided on counts as "changed" every morning until the editor answers. Each time, the new question replaces the older ones. The second entry is already marked as asked, so its line is not added again.
- Fix: keep the "second entry" line until an editor publishes, whatever other question is added. Better: work it out each morning from the feed while the event waits. Add a test with both changes and two mornings.

### M2 - Typing only a new address publishes it on the old map point, without a question
CONFIRMED, PRE-EXISTING; the claim "a new place name or address on the old map point needs a tick" is not true here. **Both configs.** `app/api/admin/draft/route.ts:62`: a new address counts only if the event already had one (`by.address && !!d.item.address`).
- Steps: (1) An editor publishes an event at Plaça Barcelona; the feed gives no address. (2) The town hall writes in the text: "Avís: l'activitat es trasllada al carrer Major, 3". (3) The job takes it off and asks. (4) The editor types "Carrer Major, 3" in Address and presses Publish. (5) A parent taps "Directions" and goes to the old square.
- W1, real pages: the answer was the queue, without a message. The family sees place `Plaça Barcelona`, address `Carrer Major, 3`, and directions to `41.469,2.0823`, the old point.
- W1b, control: typing only a new name is refused with `?error=point`.
- Fix: ask for the tick on every typed address, also when there was none. [Likely, from reading] a changed Town has the same gap.

### M3 - "The source now" can be a page that Kiddu no longer reads
CONFIRMED, PRE-EXISTING (same output on 17435cc). **Both configs, after a feed is removed or gets another address.** `lib/gathering.ts:179` and `:193`: `differences` and `nowSays` use every page stored with the event. `pipeline/run.ts:152`, `heard`, never removes the page that is no longer read.
- Steps: (1) An editor publishes "Contes" at 11:00. (2) The owner deletes one of two feeds, or changes `www.santcugat.cat` to `santcugat.cat`. (3) The town hall moves the event to 17:00; the editor takes that. (4) Later the town hall changes only a sentence. (5) The review page asks: "The source now: 2027-01-05 11:00" or "The draft: 2027-01-05 17:00". (6) An editor who trusts the source chooses 11:00. A parent comes six hours early.
- R2, both ways: `"When":{"source":["2027-01-05 11:00"],"draft":"2027-01-05 17:00"}`, while the feed says 17:00. I did not press the last button in the probe; the wrong choice is what the page offers.
- The commit makes event numbers survive the "www." change, so it invites this step. The town hall's `www` address already redirects to the one without.
- Fix: when the job reads an event, drop pages that are not in the list of active sources if at least one active page lists it. On the review page, show only active pages as "The source now".

## MINOR

### m1 - "And back again" also appears when only one of two feeds still says the old time
CONFIRMED, INTRODUCED: the claim says it appears only when the source went back. `pipeline/run.ts:360`. R3: feed a says 17:00, feed b still says 11:00. The note says "changed at the source after you decided, and back again", and below it the page shows "The source now: 17:00". The event stays off and the choice is right. Only possible with two feeds, so with the proposed settings. Fix: write it only when every page that lists the event says what it said at the decision.

### m2 - Age 18 or more, or a price above 500, is dropped without a word
CONFIRMED, PRE-EXISTING; an exception to "what the editor types is what is published". `app/api/admin/draft/route.ts:12`, `num`. W3: the form showed "Age from 18" from the feed and the editor typed the price 600. After Publish both are empty, so families are not told that it is for adults. In today's agenda 12 entries have an age of 18 or more, all "Va x Tu" for young people, which the proposed filter leaves out. Fix: refuse a value outside the range and say so.

## What the commit claims
| Claim | Result |
|---|---|
| What the editor types is published; the list counts only when changed | [Certain] True for title, time and place (W2c, M1 test). Exceptions: M2, m2 |
| Typing and choosing the source, or list and typed place: nothing saved, says so | [Certain] True (W2, W2b) |
| A new name or address on the old point needs a tick | [Certain] True for a name (W1b). **Not true** for a first address: M2 |
| An event needs a starting day and cannot end before it starts | [Certain] True (W2) |
| Publish refused for a published event: nothing stored | [Certain] True for five refusals, compared byte by byte (W2); "cancelled" is covered by the gate |
| The words decide only about new events; undecided and out of the words: asks, unless another feed lists it | [Certain] True (R4, three cases) |
| Without a time: last day shown, the filled-in clock time stays | [Certain] True (R8) |
| An open page notices any change of the source's entry | [Certain] True for text, point and last day (W5, R8) |
| A moved point is shown with distance and map link | [Certain] True (W5: 3.5 km) |
| Only the text changed: said, highlighted, removed text listed | [Certain] True (W5). See M1 for what it hides |
| "And back again" only when the source went back | [Certain] True with one feed. Not with two: m1 |
| Deleted source: past events forgotten, decisions kept | [Certain] True (R7: rejected one kept in January, forgotten by August) |
| Numbers the same with or without "www." | [Certain] True (R5). See M3 |
| Second, cancelled entry: first off, editor asked once per version | [Certain] Off and asked: true (R1, R6). The question can vanish: M1 |

The owner's three rules in `docs/ADMIN.md` match the code, except that the line "A new place needs a new point on the map" does not cover M2.

## Checklist
| Item | What I ran or read | Result |
|---|---|---|
| 1 Private stays private | Diff | [Certain] Fine. No party, plan or family page or route in this range |
| 2 Ids are public | W6 | [Certain] Fine. A draft id without the key gives 404 |
| 3 No child data, cookies, location | Diff | [Certain] No new family field or cookie. The conflict in features 18-20 still waits for Assel |
| 4 Photos | Not touched | Gate only |
| 5 Host and admin areas | W6 | [Certain] Review page, publish, save, reject and the job answer 404 without the key. Host pages not touched |
| 6 Party storage | R9, Q12: nine kinds of family documents before and after runs | [Certain] Identical |
| 7 live-party.test.ts | `git diff`, both ranges | [Certain] Empty; it passes |
| 8 Ordinary use loses nothing | Diff | [Certain] No answer code changed |
| 9 Deletion promises | Diff | [Certain] This range does not touch the cleanup |
| 10 features and config | `git diff`, both ranges | [Certain] Empty |
| 11 Steps not weakened | `git diff`, both ranges | [Certain] Empty for this range; the two older lines keep their assertion |
| 12 Failing test first | See below | [Certain] Every part I reverted makes a test fail. No test covers M1, M2 or M3 |
| 13 Values from config | Diff | [Certain] No new limit in code. 150 metres for "same point" is still fixed there, as before |
| 14 Test hooks | Diff | [Certain] No test-hook file changed in either range |
| 15 AI output | Diff | [Certain] This range changes no model code |
| 16 Gate | See the top | [Certain] **Met** |
| 17 No lost updates | Q11; reading | [Certain] Publish and Save still write only if the draft is unchanged. Reject still writes without that check, as before |
| 18 Phone | W6 at 320 px, light and dark | [Certain] Review page: no sideways scroll, no serious axe problem, no script error, tick row 63 px, map link 24 px. Admin texts are in English only, as before |

**The switch from today's store.** Q10 ran today's real agenda over 40 drafts in the November shape. Today's config: 0 public, 34 waiting. Proposed settings: 70 public, 3 waiting for a location. Every public event matches the feed, and a second quiet morning changed nothing. Q11: 210 random days with 420 editor clicks, no broken rule. It does not cover M1-M3.

### Fixes I reverted to see their tests fail
- Unit tests (`after-publishing.test.ts`), 14 parts, one at a time in separate copies; **all 14 fail as they should**: known events read despite the words; the question about the words; the second entry; asking once; the deleted source; "and back again"; the notice named after a decision; "www."; the last day without a time; the filled-in clock time; the fingerprint in the page's mark; the distance; the kept old text; the last day in the source text.
- Browser tests (`editor.spec.ts`), six parts reverted together in one build: the list counting only when changed, "both", "place", the end before the start, and nothing stored when refused as cancelled or without a location. The five tests about them fail; the other seven pass. Reverted together, so this does not prove each part has its own test.
- Not reverted: the tick for the point, the missing starting day, the dark-mode colour.

## Limits of this review
- Only Chromium was used, and map tiles were blocked here.
- The browser probes ran with today's config only; the proposed settings were probed through the job (R1, R4, R6, Q10, Q11).
- The job was not timed on Netlify or run against Blobs. What the live store holds comes from the brief.
- Round 10's probes were not run again as they are; R and W cover the same four MAJORs in new steps, together with the new tests.
