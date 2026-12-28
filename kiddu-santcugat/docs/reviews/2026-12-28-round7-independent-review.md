**Live version (ef2ea32): SAFE TO KEEP LIVE.** I found no new privacy, allergy-note or party problem. M8 below is already in it, but it only touches demo events today.
**b55b1e9 with today's config: SAFE TO DEPLOY.** The daily job only fills the review queue; families see no new events. Until M1-M6 are fixed, events an editor publishes by hand can still go wrong.
**b55b1e9 with the settings in proposal 22: FIX FIRST.** M1-M8 must be fixed before `auto_publish: true`. Each one can leave a family with a cancelled event, a wrong time, or an event an editor removed.

# Independent review, round 7 (2026-12-28)

- Subject: `ef2ea32..b55b1e9`, reviewed at b55b1e95929a5d58eae69e0105fe2efecaebf1a9.
- Count: **0 BLOCKER, 8 MAJOR** (5 INTRODUCED, 3 PRE-EXISTING), **5 MINOR** (all INTRODUCED).
- Gate on b55b1e9: typecheck clean, **182 unit tests in 22 files passed, 130 browser tests passed**, none failed.
  My first gate command carried an extra argument that cut the browser part to 4 tests. I then ran the full browser suite separately; the numbers come from those two runs.
- No request went to production, Netlify's API or Blobs. The town hall's feeds were read twice, plus one earlier attempt that only got redirects. OpenStreetMap was not contacted.
- Probes: `probes/round7-probe.mts` (R1-R12, a fake town hall) and `probes/round7-web.mjs` (W1-W5, the built site with the proposed settings and the real agenda of 28 December).

## What this means
[Certain] The daily job does not touch parties, plans, classes or families (R12), and nobody can start it without the key (W1).
[Certain] The facts it reads from today's real agenda look right: 70 events would publish and 3 would wait for a place.
[Certain] The weak part is what happens **after** an event is published: cancellations, changes and editor decisions.
[Guessing] How often the town hall cancels in each of these ways. Today's feed has no cancelled event to learn from.

## MAJOR

### M1 - Explicitly cancelled events stay public when many are cancelled, or when another feed is down
CONFIRMED, INTRODUCED. `pipeline/run.ts:128-140` (guard at `:132`, other sources at `:135`), `pipeline/feeds.ts:70`.
- Cause: a title saying "CANCEL·LAT" is treated the same as an event that vanished. The protection against a broken feed then blocks it.
- Steps, first way: (1) A storm makes the town hall mark at least 5 events, and more than half of those known from that feed, as cancelled. (2) The job runs. (3) A parent opens the map.
- R1: 6 of 8 say CANCEL·LAT; all 8 stay public. Only the dashboard says "6 of 8 are suddenly missing; nothing was taken off". Control R1b: 4 of 8 cancelled are taken off.
- R2b: 3 moved from 17:30 to 16:00 and 3 cancelled: both times are public, and the cancelled ones too.
- Steps, second way (R3): the event is in both feeds, one feed says cancelled and the other cannot be read that morning. It stays public.
- Fix: take an event off at once when a feed says it is cancelled, whatever the count or the other feed says. Keep the guard only for events that vanish without a word.

### M2 - Cancellations written another way, or in the description, are not seen
CONFIRMED in code; PLAUSIBLE that the town hall writes them so. INTRODUCED. `pipeline/feeds.ts:61` and `:70` (only the title, fixed words).
- Steps: (1) The town hall adds "ACTIVITAT CANCEL·LADA per la pluja" to the description. (2) The job runs. (3) A parent sees the event as normal, "checked" today.
- R4b: still public, although the job stored that sentence for the editor. R4c: "CANCEL·LAT" in the place field publishes too.
- R4: titles with "ANUL·LAT", "Posposat" and "S'ajorna" publish. Here the parent can at least read it in the title.
- Evidence: the real feed already announces a postponement in a description ("es posposa al 5 de novembre").
- Fix: look for these words in the title, place and description, and add anul·lat, posposat and s'ajorna. A match in the title removes the event. A match elsewhere takes it off and puts it in the queue, because a description can also mention refunds.

### M3 - An event lasting several days cannot be withdrawn once it has started
CONFIRMED, INTRODUCED. `pipeline/run.ts:130` (only events that start later) and `pipeline/feeds.ts:74`.
- Steps: (1) A fair from 28 December to 5 January is published. (2) On the 29th the title becomes "CANCEL·LAT Fira". (3) On the 30th a parent picks "Today".
- R5: "Fira" is shown.
- Today's feed has 9 events of several days, all exhibitions that the proposed words leave out.
- Fix: compare with the end of the event, and do not reject a running event as "already happened".

### M4 - A small change of title undoes the editor's correction or removal
CONFIRMED, INTRODUCED. `lib/gathering.ts:39-42` (identity is title + time + place), `pipeline/run.ts:222-231`.
- Steps: (1) An editor corrects an event from 11:00 to 17:00, and takes another off. (2) The town hall adds "- EXHAURIT" or "- 2 funcions" to the titles. (3) The job runs.
- R8: the first is public again at **11:00**, the second is public again.
- The commit says that what an editor changed or took off stays so. That holds only while title, time and place stay identical.
- Fix: recognise an event by the feed's own number. `guid` is already read and never used; in the real agenda all 254 are different, and all 40 of the children's feed appear in the whole agenda. When an edited or removed event changes, ask the editor.

### M5 - An editor's click during a run is overwritten
CONFIRMED, INTRODUCED. `pipeline/run.ts:96-107`: drafts are read at the start and written back whole after the feeds arrive.
- Steps: (1) The morning run starts, or an editor presses "Read the sources now". (2) During those seconds an editor presses Unpublish. (3) The run ends.
- R6: the event is public again and the mark "taken off by an editor" is gone, so nothing corrects it later.
- R6b, also with today's config: an editor publishes with a corrected time during a run. The event stays public, but its draft goes back to "pending" with the old time.
- The window was 6.6 seconds with the real feeds. Rare, but silent.
- Fix: before writing each draft, read it again with the store's conditional update and leave it alone if it changed since the run began. Decide what to publish after that.

### M6 - "Reject" on an event that is already public leaves it public for good
CONFIRMED. PRE-EXISTING in `app/api/admin/draft/route.ts:25-31`; the daily job makes it easy to reach.
- Steps: (1) An editor leaves a queue page open. (2) In the morning the event publishes itself. (3) The editor writes a reason and presses Reject.
- W5: the draft says "rejected", the public page still answers 200. The list of rejected ones says "Never shown to families".
- R7: if the town hall later cancels it, it still stays public, because rejected drafts are never withdrawn.
- Fix: rejecting must also remove the public event. The job should remove any public event whose draft is rejected.

### M7 - A plan with friends does not say that its event was withdrawn
CONFIRMED. PRE-EXISTING page (`app/[lang]/p/[id]/page.tsx:45-57`); this range makes withdrawals automatic.
- Steps: (1) A parent makes a plan for the Mira-sol parade and shares it on WhatsApp. (2) The town hall cancels and the event is withdrawn. (3) A friend opens the plan.
- W3 (event removed with the editor's Unpublish, which removes the public event as the job does): the plan still shows the title, "Tue 5 Jan, 18:00" and "I'm in". "Place" leads to "Page not found".
- Fix: when the event is no longer public, the plan page should say "This event is no longer on the town hall's agenda, check before you go". The event's own link should say the same. No stored plan has to change.

### M8 - The plan form proposes today at 10:00 for an event on another day
CONFIRMED, PRE-EXISTING. `app/[lang]/plan/new/page.tsx:27` (15 days) and `:64-66`. Real dated events make it matter.
- Steps: (1) A parent opens the parade of 5 January at 18:00 and presses "Plan with friends". (2) Writes a name and sends without changing the day.
- W4: the form proposes 28 December, 10:00. Friends would be invited to the parade on the wrong day and at the wrong time.
- An event more than 14 days away cannot be given its right day at all; the real agenda runs to May.
- Fix: start from the event's own day and time, and offer the days on which it takes place.

## MINOR

### N1 - Listed hours the job cannot read become "Public space, open to everyone"
CONFIRMED in code, INTRODUCED. `pipeline/osm.ts:38-62`, `lib/filters.ts:46`.
- R11: "Oct-Mar: Mo-Su 10:00-18:00", "Mo-Su off" and "Sa,Su off" are all read as "no hours", so the place shows on any day. Assel's decision says listed hours still count.
- R11b: playgrounds marked for residents only, or with a fee, also count as open to everyone.
- Today's copy has no such case; the live OpenStreetMap service was not read.
- Fix: count a place as open only when no hours are listed at all. If they exist but cannot be read, say "Hours not specified". Leave out places for residents and ones with a fee.

### N2 - The checked-in copy is not used when the service refuses everything
CONFIRMED, INTRODUCED. `pipeline/run.ts:160` runs before `:166`, and `pipeline/fetch.ts:60`.
- R10: a server that answers 403 to every address, robots.txt included, gives "Blocked by robots.txt" and 0 places. The test only covers a refused question with a working robots.txt.
- Fix: treat a 401 or 403 on robots.txt as "do not ask", and use the copy in that case too.

### N3 - Events of a source removed from the config are never withdrawn
CONFIRMED, INTRODUCED. `pipeline/run.ts:153-156`. R9: the source is removed, its event is cancelled, and it stays public until its day passes.
- Fix: when a source is no longer enabled, take off or queue the events only it vouches for.

### N4 - Pins that share a point are drawn far from it on the first view
CONFIRMED by calculation, INTRODUCED. `lib/spread.ts:7`, `components/MapView.tsx:26`.
- With the real agenda, 17 events share Plaça Barcelona. The farthest pin is 57 pixels away, about 1.6 km at the opening zoom. Zooming in corrects it, and "Directions" uses the true point.
- Fix: one pin with a number until the parent zooms in, or a much smaller limit.

### N5 - New behaviour values are fixed in the code
CONFIRMED, INTRODUCED. Checklist 13. "5 events and more than half" (`run.ts:132`), 7 days as a fallback (`run.ts:163`), 60 metres (`osm.ts:24`), 300 metres (`osm.ts:109`).
- Fix: propose them to Assel as config lines.

## What the commits claim
| Claim | Result |
|---|---|
| Daily, without AI, weekly for places | [Certain] True; web pages answer "needs AI" |
| Publishes only when the config allows it | [Certain] True |
| Cancelled ones are withdrawn | [Certain] In the simple case. Not in M1, M2, M3 |
| A broken feed takes nothing off | [Certain] True for down, empty and nearly empty |
| What an editor changed or took off stays so | [Certain] Not in M4, M5, M6 |
| A changed time replaces the old one | [Certain] True, even when all move at once (R2). Not when mixed with cancellations (R2b) |
| Past events leave the queue | [Certain] True |
| Copy of OpenStreetMap with its own date | [Certain] True when only the question fails. See N2 |
| Prices, ages, themes, indoor or outdoor | [Certain] I compared prices and ages with the description of every selected real event that states one: no wrong value found |
| Adults help text | [Certain] Now true: 0 means nobody, empty keeps the number. Changed in ca, es and en |
| Public spaces on any day | [Certain] True, within Assel's decision. Exception: N1 |

## Checklist
| Item | What I ran or read | Result |
|---|---|---|
| 1 Private stays private | Diff; W1; what the job logs | [Certain] No party page or route changed. The job's answer and log hold sources and counts, no family data |
| 2 Ids are public | Diff | [Certain] Not touched |
| 3 No child data, cookies, location | Diff | [Certain] No new field or cookie. The conflict with features 18-20 still waits for Assel |
| 4 Photos | Not touched | Gate only |
| 5 Host and admin areas | W1: no key, wrong key, empty key, forged cookie, foreign return address | [Certain] All 404; GET 405; the right key 200. The admin cookie is not sent from other sites |
| 6 Party storage | R12: party, plan, group and profile documents before and after three runs | [Certain] Identical. The job writes only `draft:`, `run:`, `page:` and `catalogue:items` |
| 7 live-party.test.ts | `git diff` | [Certain] Empty; passes |
| 8 Ordinary use loses nothing | Diff | [Certain] No answer code changed. Round 6 N2-N4 stay open |
| 9 Deletion promises | Diff of `/api/cleanup` | [Certain] Only the key check moved to `lib/bell.ts`, with the same rule |
| 10 features and config | `git diff` | [Certain] Empty |
| 11 Steps not weakened | `git diff` | [Certain] One step reads the new document with the same check; one text check became stricter |
| 12 Failing test first | Reverted each part in a separate copy: public spaces, the copy, its date, withdrawal, the guard, the editor's hold, past events, finished events, pins, reading of facts | [Certain] Each made at least one test fail for the right reason. The HTML escaping of map labels was read, not tested |
| 13 Values from config | Diff | N5 |
| 14 Test hooks | `lib/test-hooks.ts`, `run.ts:38` | [Certain] Unchanged and still off on Netlify. `KIDDU_SOURCES_PATH` works everywhere, but only the owner can set it |
| 15 AI output | Diff | [Certain] The hosted job never calls a model |
| 16 Gate | See the top | [Certain] 182 + 130 passed |
| 17 No lost updates | `changeItems`, R6 | Public events share one document with conditional writes: fine. Drafts are not: M5 |
| 18 Phone | W2 at 320 px, ca, es (dark), en, with the real agenda; screenshots | [Certain] No sideways scroll, no serious axe problem, texts in three languages |

## Good to know
- [Certain] A cancellation made after the morning run shows only the next day. The page links to the town hall.
- [Certain] If the live OpenStreetMap service never answers, all places disappear after 27 February 2027, 90 days after the date of the copy.
- [Likely] The run fits in Netlify's time limit: 6.6 seconds from here for both town hall feeds. I could not confirm the current limit, nor time it with Blobs.

## Limits of this review
- Only Chromium was used. OpenStreetMap was tested only through the copy and made-up answers.
- That the live store has no published items comes from the brief; I did not check it. Any item published by hand under the old `item:` keys would no longer be shown.
