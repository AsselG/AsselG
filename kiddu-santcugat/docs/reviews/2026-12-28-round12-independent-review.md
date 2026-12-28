**Live version (ef2ea32): SAFE TO KEEP LIVE.** It has no daily job and, as the brief says, no published events. I found no new privacy, allergy-note or party problem.
**6607787 with today's config: SAFE TO DEPLOY**, as long as the one feed keeps its address. M1-M3 need two feeds. M4 needs a changed address and must be fixed before anyone changes it.
**6607787 with the settings in proposal 22: FIX FIRST.** M1, M2, M3 and M4: with two feeds, a family can still be sent to a cancelled event or to a wrong time.

# Independent review, round 12 (2026-12-28)

- Subject: `eb1c35e..6607787`, reviewed at 660778718dff4b1833eb1e358ad1f126f7c97739. `ef2ea32..eb1c35e` was read for interactions, not reviewed again line by line.
- Count: **0 BLOCKER, 4 MAJOR** (all PRE-EXISTING), **5 MINOR** (1 INTRODUCED, 4 PRE-EXISTING).
- Labels compare with eb1c35e, where I ran the same job probes. PRE-EXISTING can still be new for families: the live version has no daily job.
- Gate on 6607787, run once: typecheck clean, **298 unit tests in 23 files passed, 151 browser tests passed, 0 failed**.
- No request went to production, Netlify's API or Blobs. The town hall's two feeds were requested twice each: the first answer was only a redirect. The saved copies were used after that.
- Probes: `probes/round12-probe.mts` (S1-S11, a fake town hall) and `probes/round12-web.mjs` (X1-X8, the built site, today's config).

## What this means
[Certain] The three MAJORs of round 11 are closed for the steps it described.
[Certain] All four MAJORs here are about the same thing: what happens when the set of pages behind an event changes. The commit handles two feeds that both speak on the same morning. It does not handle one that goes silent or drops the event.
[Likely] They will be rare. In today's saved feeds, all 40 events that are in both say exactly the same. They are MAJOR because of what happens to a family, as the brief asks, not because they are likely.

## MAJOR

### M1 - A feed that was down puts the old time back over a move that was already shown
CONFIRMED, PRE-EXISTING (same public result on eb1c35e). **Proposed settings only.** `pipeline/run.ts:176-179`: `disagree` compares only pages read this same morning.
- Steps: (1) Feeds a and b list "Contes" at 11:00; it published itself. (2) The town hall moves it to 17:00. Feed a says so, feed b is down. Families see 17:00, as intended. (3) Next morning a is down, and b is back but still says 11:00. (4) The job puts 11:00 on the site by itself. (5) A parent comes six hours early.
- S1: after (2) `17:00 (auto)`; after (4) `11:00 (auto)`, `"issues":[]`. The stored draft even holds the difference: `source 17:00, draft 11:00`. The morning both feeds work, it goes to the editor (control S1b).
- Fix: a page may override an older word of another page only when it says something new itself. If b repeats what it said before a's move, ask the editor. Test it with the two feeds down on alternate mornings.

### M2 - When the page an editor relied on drops the event, nobody is asked
CONFIRMED, PRE-EXISTING. **Two feeds, whether `auto_publish` is on or off.** `pipeline/run.ts:202-206`: if any other page is left, the page is removed without a question, whatever the other page says. `docs/ADMIN.md` says any change after a decision asks again.
- Steps, cancelled: (1) Feed a lists "Contes" as usual, feed b says "CANCEL·LAT Contes". (2) The editor calls the organiser, ticks the box and publishes. (3) The town hall now also removes it from a. (4) The only page left says cancelled. (5) The event stays public and a parent goes.
- S2: public before and on 5 January, the day itself; `cancelledBy: [b]`, no issue. The mirror case, b dropping it, does ask (S2b). Deleting feed a in config gives the same result (S2c).
- Steps, another time (S3): a says 17:00, b 11:00, and the editor chooses 17:00. Then a drops it. The only page left says 11:00, families see 17:00, and nobody is asked.
- Fix: for an event an editor decided on, ask when a page drops it, or is no longer read, and a page that is left says cancelled or differs from the draft.

### M3 - A warning or a disagreement ends when the feed that raised it drops the event, and it publishes itself
CONFIRMED, PRE-EXISTING; the claims "not taken back by another feed" and "until they agree" are not true here. **Proposed settings only.** `pipeline/run.ts:149-151` and `:203-205`: the page's questions leave together with the page.
- Steps: (1) An event nobody decided on is in both feeds. (2) Feed a's text says "Avís: l'activitat se suspèn per pluja". It goes off and waits, as it should. (3) Before the editor looks, a drops the event; b still lists it as usual. (4) The job publishes it again by itself. (5) A parent goes to a cancelled event.
- S4: after (2) `pending, "the text mentions a cancellation or a change"`; after (4) `published (auto)`, `"issues":[]`. With "cancelled" in the title instead, the editor is asked (control S4b).
- S5: a says 17:00, b 11:00, the editor is asked. Then a drops it: 11:00 publishes itself.
- Fix: treat this like the title case. If the page that is dropped, or no longer read, had an open question, keep the question until an editor answers.

### M4 - After a feed gets another address, a return to the first time is accepted without a question
CONFIRMED, PRE-EXISTING. **Both configs, only on the morning a feed is first read at a new address, or a feed is added.** `pipeline/run.ts:379` and `:170`: a page that is new for the event counts as "says the same" when it matches `d.key`, but that key keeps the first day and time after an editor accepts a change.
- Steps: (1) An editor publishes "Contes" at 11:00. (2) The town hall moves it to 17:00 and the editor takes that. (3) The owner changes the feed's address, for example drops "www.", which the town hall already redirects. (4) By the next morning the town hall has moved it back to 11:00. (5) The site keeps 17:00, nobody is asked, and it stays so.
- S6: `17:00 (editor)`, `"issues":[]`, while the only feed says 11:00.
- Fix: compare the new page with what the draft says now (day, time, place), not with the stored key.

## MINOR

### m1 - A second entry that says "cancelled" in other words is dropped without a word. Assel should decide
CONFIRMED, PRE-EXISTING, both configs. `pipeline/run.ts:294-300`. The rule of 28 December is "same title, day, time and place", so the code follows it. But a family can go to a cancelled event:
- S11, first entry still public: "Contes. Cancel·lat per pluja" and "ACTE CANCEL·LAT: Contes". Found: "CANCEL·LAT Contes", "CANCEL·LAT! Contes", "Contes (CANCEL·LAT)", "Contes - ajornat".
- S7, also still public: a second entry without the time, or without the place.
- Fix: list cancelled entries that match nothing on the dashboard, or ask about an event with the same day and a title contained in the other. The saved feeds have no cancelled entry today.

### m2 - After a feed was off for a day, an event an editor published stays off without a reason
CONFIRMED, INTRODUCED: eb1c35e kept the line. `pipeline/run.ts:414`. S10 and X7: feed off, then on again, nothing changed. The event is `pending`, `"issues":[]`, no banner. An event nobody decided on comes back by itself, a day after the feed does. Nobody goes to a wrong place, but the editor does not see why it is waiting. Fix: put it back if the page says what it said at the decision, or replace the line with "its source is read again".

### m3 - Long texts are still cut without a word
CONFIRMED, PRE-EXISTING; an exception to "refused, not dropped". `app/api/admin/draft/route.ts:67-68, 79, 89, 95`. X4: a place of more than 80 characters from the feed, not touched by the editor, was published as "...a la plaça de la Vila, "; the title was cut from 138 to 120; a link of 323 characters to 300, so it can break. In today's feeds no place is that long and one title is, for adults. Fix: keep what was not touched, and refuse what is too long.

### m4 - Typing a new name and point leaves the old town
CONFIRMED, PRE-EXISTING; an exception to "a part of the place needs a tick". `app/api/admin/draft/route.ts:72`. X3: name "Teatre La Sala" and a point in Rubí were accepted without a tick. The family sees "Sant Cugat del Vallès · 5.0 km" as the address. Directions go to the right point. Fix: count the place as whole only if the town was changed too, or ask for the tick.

### m5 - The old end is only checked for events of one day
CONFIRMED, PRE-EXISTING. `app/api/admin/draft/route.ts:76`. X2: an event from the 5th at 22:00 to the 6th at 01:00, start changed to the 4th, was published as the 4th to the 6th. Fix: ask whenever the start day changes and the end does not.

## What the commit claims
| Claim | Result |
|---|---|
| Each question replaces only itself; all open ones are listed | [Certain] True (round 11's R1, X5). A second entry that was already answered is not named again when only the text changes later (S8) |
| Listed also right after it is taken off or refused | [Certain] True (gate; fails when reverted) |
| One feed does not take back what another announces | [Certain] True while both list it. **Not true** when the first drops it: M3 |
| Two feeds that differ: to the editor until they agree | [Certain] True when both are read. **Not true**: M1, M3 |
| A feed that is down does not hold back a move | [Certain] True, but see M1 for the next morning |
| A refused event shows the second, cancelled entry | [Certain] True (gate; fails when reverted) |
| A feed no longer read is not "the source now"; the page says so | [Certain] True (R2, X7) |
| The feed that said cancelled is no longer read: asked | [Certain] True. The reverse is not asked: M2 |
| "And back again" only when every page went back | [Certain] True (gate; fails when reverted) |
| A part of the place needs a tick, a point from 150 metres | [Certain] True for each alone (X1: 1 km asks, 100 m does not). Exception: m4 |
| The source's place brings its town | [Certain] True (gate; fails when reverted) |
| Values that cannot be used are refused, nothing saved | [Certain] True for all ten tried, waiting and public (X1). A link with `http://` is accepted, although the text says https://. Long texts: m3 |
| New start day with the old end of a one-day event is refused | [Certain] True, both directions (X2). See m5 |
| Start, end, place and address whole on a small phone | [Certain] True at 320 px (X8) |

## Checklist
| Item | What I ran or read | Result |
|---|---|---|
| 1 Private stays private | Diff | [Certain] Fine. No party, plan or family page or route in this range |
| 2 Ids are public | X8 | [Certain] Fine. A draft id without the key gives 404 |
| 3 No child data, cookies, location | Diff | [Certain] No new family field or cookie. The conflict in features 18-20 still waits for Assel |
| 4 Photos | Not touched | Gate only |
| 5 Host and admin areas | X8 | [Certain] Review page, publish, save, reject and the job answer 404 without the key, the page also with a made-up cookie. Host pages not touched |
| 6 Party storage | S9, R9, Q12: nine kinds of family documents before and after runs | [Certain] Identical |
| 7 live-party.test.ts | `git diff`, both ranges | [Certain] Empty; it passes |
| 8 Ordinary use loses nothing | Diff | [Certain] No answer code changed |
| 9 Deletion promises | Diff | [Certain] This range does not touch the cleanup |
| 10 features and config | `git diff`, both ranges | [Certain] Empty |
| 11 Steps not weakened | `git diff`, both ranges | [Certain] Empty for this range; the two older lines keep their assertion |
| 12 Failing test first | See below | [Certain] Every part I reverted makes a test fail. No test covers M1-M4 |
| 13 Values from config | Diff | [Certain] 150 metres, ages 0-99 and price 0-500 are fixed in code, as before |
| 14 Test hooks | Diff of this range; read `lib/test-hooks.ts` | [Certain] Not changed; off on Netlify and with remote Blobs |
| 15 AI output | Diff | [Certain] This range changes no model code |
| 16 Gate | See the top | [Certain] **Met** |
| 17 No lost updates | Reading; Q11 with overlapping runs | [Certain] Publish and Save write only if the draft is unchanged. Reject still writes without that check, as before |
| 18 Phone | X8 at 320 px, light and dark, four messages | [Certain] No sideways scroll, no serious axe problem, no script error, nothing cut in the four fields. Admin texts are in English only, as before |

**The switch from today's store.** Q10 ran today's real agenda over 40 drafts in the November shape. Today's config: 0 public. Proposed settings: 70 public, 3 waiting for a location. Every public event matches the feed, and a quiet second morning changed nothing.
**Random days.** The builder's probe ran with three seeds (1,896 days) and round 9's Q11 for 847 days with 1,694 editor clicks: no broken rule. Neither checks the steps of M1-M4: in the builder's probe a feed never drops an event it lists, and feeds that are down are left out of the comparison.

### Fixes I reverted to see their tests fail
- Unit tests (`after-publishing.test.ts`), 14 parts, one at a time in separate copies; **all 14 fail as they should**: a question replacing only itself; texts kept per feed; the notice named with a new question; feeds that disagree; a feed that is down not holding back a move; staying asked while one is down; the second entry on a refused event; dropping unread pages when reading; the same in the daily pass; the cancelling feed no longer read; "and back again"; "no longer read" for waiting events; warnings after taking off or refusing; the town.
- Browser tests (`editor.spec.ts`), five parts reverted together in one build: refused values, the old end, the tick, "no longer read" on the page, and the phone layout. Six tests fail, 11 pass. Reverted together, so this does not prove each part has its own test.

## Limits of this review
- Only Chromium was used.
- The browser probes ran with today's config only; the proposed settings were probed through the job.
- M1-M4 were made with a fake town hall. I have not seen the real feeds disagree.
- The job was not timed on Netlify or run against Blobs. What the live store holds comes from the brief.
