**Live version (ef2ea32): SAFE TO KEEP LIVE.** It has no daily job and, as the brief says, no published events. I found no new privacy, allergy-note or party problem.
**ff30a70 with today's config: SAFE TO DEPLOY.** Neither MAJOR below can start with one feed that stays on at its address and no web page switched on.
**ff30a70 with the settings in proposal 22: SAFE only if the feed block is replaced in one edit and every `type: web` source stays off.** Fix M1 before a feed is ever switched off and then moved, and M2 before a web page is read with `auto_publish: true`.

# Independent review, round 13 (2026-12-28)

- Subject: `6607787..ff30a70`, reviewed at ff30a70678fb6c32a83c849c0eac5ef4ac072c0b. `ef2ea32..6607787` was read for interactions, not reviewed again line by line.
- Count: **0 BLOCKER, 2 MAJOR** (both PRE-EXISTING; this commit makes one case of M2 happen sooner), **3 MINOR** (2 INTRODUCED, 1 PRE-EXISTING).
- By the stop rule this range is **not cleared**, because two MAJORs are open. Whether to deploy under the conditions above is Assel's decision.
- Labels compare with 6607787, where I ran the same job probes. PRE-EXISTING can still be new for families: the live version has no daily job.
- Gate on ff30a70: typecheck clean, **313 unit tests in 23 files passed, 155 browser tests passed, 0 failed**.
- I started the gate twice. In the first run I passed an extra argument by mistake, and only 4 browser tests ran. The numbers above are from the second, complete run.
- No request went to production, Netlify's API or Blobs. From www.santcugat.cat I read robots.txt and the two feeds, once each; the rest used the saved copies.
- Probes: `probes/round13-probe.mts` (T1-T14, a fake town hall), `probes/round13-real.mts` (U1-U3, the saved real agenda) and `probes/round13-web.mjs` (Y1-Y5, the built site with today's config).

## What this means
[Certain] The four MAJORs of round 12 are closed for the steps it described.
[Certain] Both MAJORs here have one cause: when a feed gets a new address, an event the new address does not list has no link to that feed, so nobody notices that it was dropped.
[Likely] Both are rare. They are MAJOR because a family can end up at a cancelled event, as the brief asks.

## MAJOR

### M1 - Published while its feed was off, then dropped by the feed at its new address: it stays public
CONFIRMED, PRE-EXISTING (same result on 6607787). Whether `auto_publish` is on or off. `pipeline/run.ts:432` (`d.unread` is already true, so nothing is asked) and `:206-207` (only events that already have the new address count as missing).
- Steps:
  1. An editor published "Contes". The owner switches the feed off, for example because its address stopped working.
  2. Next morning the event goes to the queue: "its source is no longer read". The editor calls the organiser and publishes it again.
  3. The town hall cancels it by removing it from the agenda.
  4. The owner switches the feed on again at a new address.
  5. The event stays public with no question, and a parent goes.
- T14, morning of 5 January, the day itself: `"public":["Contes @2027-01-05T11:00 (editor)"]`, `"unread":true,"issues":[]`.
- Controls: read again at the **same** address, it is taken off. Moved **without** a day off, the editor is asked.
- The builder's random days find it too, with `SEED=13`: "an editor saw ..., now null". Seed 77 finds nothing.
- The editor was warned while the feed was off, and `docs/ADMIN.md` says such an event stays. But the feed is read again now, so the town hall can be heard and is not.
- Fix: remember which feeds were read when the editor decided. When a feed of the town is read again and does not list an event that is still to come, ask the editor once. Test it with an off day and a new address together.

### M2 - A web page read by hand publishes by itself what the feed had dropped, announced or moved
CONFIRMED. **Only with a `type: web` source switched on and `auto_publish: true`**; neither today's config nor the proposal has one. The commit's claim "a web page read by hand does not publish it again" holds only while the feed keeps its address.
- **a. Dropped, then a new address** (T2, PRE-EXISTING). `run.ts:394` looks for the feed's "gone" mark, but `:179` has just removed that page because its address is no longer read.
  1. The feed drops "Contes", and it goes off.
  2. The owner changes the feed's address.
  3. The owner reads the web page by hand, and it still lists the event.
  4. The job publishes it: `Contes @2027-01-05T11:00 (auto)`, `"issues":[]`.
- **b. A notice is forgotten** (T3, T3b). The feed's text says "Avís: es trasllada a dijous", so the event waits. The feed is switched off, or moves and drops it. The web page is read by hand and the event publishes itself on the old day. `run.ts:157-158` keeps only the questions of pages that are still read. On 6607787 this took a second reading a day later; on ff30a70 the first one is enough (`:179`, `:174`). The same is true for an event that was dropped on the morning of the new address (T2c).
- **c. Moved, and the web page is behind** (T4, PRE-EXISTING). The feed moves it from 11:00 to 17:00; the web page still says 11:00. Families see both: `["Contes @2027-01-05T17:00 (auto)","Contes @2027-01-05T11:00 (auto)"]`. No new address is needed. `run.ts:365-369` finds no event with that time and makes a second one.
- What holds: with the same address the editor is asked (T1); also when an editor had published it (T2d), or the title said cancelled (T2e).
- Fix, one rule for all three: in a town with a feed, an event read from a web page never publishes itself; it waits for the editor. Until then, keep web pages off when `auto_publish` is on.

## MINOR

### m1 - A new address asks again about an event an editor confirmed although it says "cancelled"
CONFIRMED, PRE-EXISTING, both configs; an exception to "changing the feed keeps every decision and asks nothing twice". `pipeline/run.ts:316` looks for the decision under the new address only. T5: the title says "CANCEL·LAT", the editor ticks the box and publishes. After the new address, which says exactly the same, it is `withdrawn`. Nobody goes to a wrong place, and it is listed under "Taken off by the source". It cannot happen on the first change of settings, because nothing is published yet. Fix: use the same comparison as `isNews`.

### m2 - An event an editor decided on can leave the category for children without a question
CONFIRMED, INTRODUCED: categories count since this commit. `pipeline/feeds.ts:82-85` leaves the category out of what is compared, and `pipeline/run.ts:391` skips the filter question for published events of an editor. T6: "Infantils" becomes "Conferències i jornades". Undecided: asked. Published by an editor: still public, `"issues":[]`. `docs/ADMIN.md` says "If it no longer passes, the editor is asked". Fix: ask for these too, or say in the document that it counts only for undecided events. Adding the category to the fingerprint would ask about every earlier decision once.

### m3 - If the old feed block stays in the file as the second one, its past events never leave the queue
CONFIRMED, INTRODUCED. `pipeline/run.ts:250` reports the second feed as an error, and `:234` and `:426` keep the events of a page that could not be read. T7: an event of 30 December is still `pending` on 20 January; without the old block it is gone. Families see nothing of it. Fix: do not count a feed that is never read as "could not be read today". Replacing the block, as the proposal says, avoids it.

## What the commit claims
| Claim | Result |
|---|---|
| Only one `type: rss` source per area is read; the second shows an error, also by hand | [Certain] True (gate; Y5 shows the text on the dashboard). See m3 |
| A whole category, and other events by title words | [Certain] True for new events (gate, U1). See m2 for later |
| From the children's feed to the whole agenda: decisions stay, nothing asked twice | [Certain] True for published, corrected, refused, taken off and undecided events, and for an answered second entry (T8). Exception: m1 |
| A new page must say what an editor saw | [Certain] True for a page that lists the event (gate). One that does not list it: M1 |
| Dropped by the feed, still on a web page: off and asked; not published again by hand | [Certain] True with the same address (T1). **Not true** after a new one: M2 |
| A second "cancelled" entry on the same day takes the first off, once | [Certain] True: 15 of 15 on the real agenda (U3) |
| An entry known as its own event cancels only itself | [Certain] True (T9, T9c). If its time disappears together with the cancellation, the other screening is asked about too (T9b), which is the safe side |
| An answered second entry is named again, and is news when it comes back | [Certain] True (gate; fails when reverted) |
| Feed off and on: an editor's events wait with a reason, the rest is back the same morning | [Certain] True (T11). With a new address: M1 |
| An event that is over is not asked about | [Certain] True (T12: it leaves the queue in the same run). See m3 |
| A waiting notice stays named when its feed is off | [Certain] True until a web page is read: M2b |
| A refused event says when the feed no longer lists it | [Certain] True (gate; fails when reverted) |
| Untouched texts stay whole; too long ones that are typed are refused | [Certain] True for all six fields (Y3) |
| A new name and point need the town or a tick, also without an old point | [Certain] True (Y2) |
| A known place brings its address and town | [Certain] True (Y2) |
| A new first day beside the old last day, or the reverse, needs a tick | [Certain] True (Y1). Even with the tick it cannot end before it starts |

**The rules that were removed.** [Certain] Comparing two feeds, and the case where one of two feeds drops a cancellation, cannot be reached with one feed per area: only feeds store the facts those rules used, and only feeds mark an event as cancelled. Removing them and their tests is right. What is left of the subject is a feed beside a web page, and the old comparison did not cover that either (M2c gives the same result on 6607787).

## Notes, not findings
- [Certain] The rule "one title contains the other" also takes off an event when a short, general title is cancelled: "CANCEL·LAT Concert" at 22:00 elsewhere takes "Concert familiar de Reis" off until the editor answers (T10). That is Assel's rule of 28 December. In today's agenda, one public event has another title of the same day inside its own (U2).
- [Certain] If the feed gives a price above 500, the editor cannot publish until that price is changed, although nobody touched it (Y3). The page says why.

## Checklist
| Item | What I ran or read | Result |
|---|---|---|
| 1 Private stays private | Diff | [Certain] Fine. No party, plan or family page or route in this range |
| 2 Ids are public | Y4 | [Certain] Fine. A draft id without the key gives 404 |
| 3 No child data, cookies, location | Diff | [Certain] No new family field or cookie. The conflict in features 18-20 still waits for Assel |
| 4 Photos | Not touched | Gate only |
| 5 Host and admin areas | Y4 | [Certain] Review page, publish, save, reject and the job answer 404 without the key. Host pages not touched |
| 6 Party storage | T13: nine kinds of family documents before and after runs, a second entry, a new address, no feed at all, and eleven months later | [Certain] Identical. The party files have no change in `ef2ea32..ff30a70` |
| 7 live-party.test.ts | `git diff`, both ranges | [Certain] Empty; it passes |
| 8 Ordinary use loses nothing | Diff | [Certain] No answer code changed |
| 9 Deletion promises | Diff | [Certain] The cleanup is not touched |
| 10 features and config | `git diff`, both ranges | [Certain] Empty |
| 11 Steps not weakened | `git diff`, both ranges | [Certain] Empty for this range; the two older lines keep their assertion |
| 12 Failing test first | See below | [Certain] Every part I reverted makes a test fail. No test covers M1, M2 or m1-m3 |
| 13 Values from config | Diff | [Certain] The text limits (120, 300, 80, 60) are fixed in code, as before; the category comes from config |
| 14 Test hooks | Diff; read `lib/test-hooks.ts` | [Certain] Not changed; off on Netlify and with remote Blobs |
| 15 AI output | Diff, T1-T4 with a made-up answer | [Certain] Validation is not changed and the gate calls no model. What web pages publish by themselves: M2 |
| 16 Gate | See the top | [Certain] **Met** |
| 17 No lost updates | Reading | [Certain] Not changed: publish and save write only if the draft is the one that was read. Reject still writes without that check, as before |
| 18 Phone | Y4 at 320 px, light and dark, four messages | [Certain] No sideways scroll, no serious axe problem. Admin texts are in English only, as before |

**The switch from today's store.** U1 ran the saved real agenda over 40 drafts in the November shape, with the proposed block read from the proposal itself. Through today's config first: 0 public, then 59 public and 3 waiting for a location. Straight to the proposed settings: the same. Every public event matches the feed in title, day and place, and a quiet second morning changed nothing. In the feeds I saved, all 40 events of the children's page are in the whole agenda with the same facts.

**Random days.** The builder's probe ran with three seeds, 45 seconds each. Seed 77: no broken rule. Seeds 13 and 2024 both report M1, for the same event history, so I count it as one find.

### Fixes I reverted to see their tests fail
- Unit tests (`after-publishing.test.ts`), 14 parts, one at a time in separate copies; **all 14 fail as they should**: one feed per area; the category; a new page must say what an editor saw; dropped while a web page lists it; the web page by hand; similar titles; an entry that is its own event; the second entry named again; the second entry that comes back; the reason after a feed was off; back the same morning; nothing asked about what is over; the notice while the feed is off; the refused event that is gone.
- Browser tests (`editor.spec.ts`): the whole of `app/api/admin/draft/route.ts` put back to 6607787 in one build. Six tests fail, 15 pass: long texts, the town (two tests), the known place, and the old end (two tests). Reverted together, so this does not prove each part has its own test.

## Limits of this review
- Only Chromium was used.
- The browser probes ran with today's config only; the proposed settings were probed through the job.
- The answers of the model in M2 are made up. No web page was read and no model was called.
- The job was not timed on Netlify or run against Blobs. What the live store holds comes from the brief.
