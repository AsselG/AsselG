**Live version (ff30a70): SAFE TO KEEP LIVE.** Nothing below can reach a family with today's config: one feed at one address, nothing publishes itself, no web page switched on.
**deaa67f with today's config: SAFE TO DEPLOY.** The one MAJOR needs the feed's address to change.
**deaa67f with the settings in proposal 22: SAFE only if, right after pasting, "Read the sources now" is pressed and the dashboard shows the new feed as read, without an error.** Pasting changes the address, which is the step M1 needs. Fix M1, or have Assel accept it, before an address is changed without that check.

# Independent review, round 14 (2026-12-28)

- Subject: `ff30a70..deaa67f`, reviewed at deaa67f4220847dae009dc8413dea6e9c58ad035. `ef2ea32..ff30a70` was read for interactions only.
- Count: **0 BLOCKER, 1 MAJOR** (INTRODUCED), **7 MINOR** (5 INTRODUCED, 2 PRE-EXISTING).
- By the stop rule the range is **not cleared**: one MAJOR is open. Whether to deploy under the conditions above is Assel's decision.
- INTRODUCED / PRE-EXISTING: I ran the same probe file on ff30a70 and on deaa67f and compared.
- Gate on deaa67f, once, no extra arguments: exit 0, typecheck clean, **334 unit tests in 23 files and 155 browser tests passed, 0 failed**.
- No request to production, Netlify's API or Blobs. From www.santcugat.cat I requested robots.txt and the two feeds twice each: the first time I got only the redirect to `santcugat.cat`, the second time I followed it, as the job does. The rest used the saved copies.
- Probes: `probes/round14-probe.mts` (V1-V14, a fake town hall), `probes/round14-upgrade.mts` (W1, the saved real agenda) and `probes/round14-web.mjs` (X1-X3, the built site).

## MAJOR

### M1 - The feed gets an address that cannot be read: its events stay public and nobody is asked
CONFIRMED, INTRODUCED. With or without `auto_publish`, as soon as something is public. `pipeline/run.ts:257-270` gives every event the new address before that address has been read once. The check for "its source is no longer read" (`pipeline/run.ts:451-460`) then finds an active address and asks nothing.
- Steps:
  1. "Contes" is public, published by the job or by an editor.
  2. The owner changes the feed's address in `config/sources.yaml`, with a typing mistake, or to an address that refuses the job.
  3. The town hall cancels "Contes".
  4. Nobody opens the dashboard. On 5 January a parent opens the event and goes.
- V4, morning of the event: deaa67f `"public":["Contes 2027-01-05T11:00 (auto)"]`, `"issues":[]`. ff30a70 takes it off on the first morning: `"unread":true`, "its source is no longer read, so nobody would notice a change or a cancellation".
- X1, built site: the family page answers 200 for both cancelled events, the review queue is empty, and the only sign is `Error: HTTP 404` on the dashboard. On the review page of the event an editor had corrected, the old text is shown as "The source now", with no warning. `docs/ADMIN.md` says a feed at another address is not shown that way.
- [Certain] The same address failing for days gives the same result, on both versions. Proposal 22 describes that as wanted ("the events stay and the dashboard shows the problem"), and the builder has a test that treats a new address the same way. I rank it MAJOR because the brief does so for a family sent to a cancelled event, and because the version before protected against it.
- [Likely] It is rare. The proposed address answered today (254 events, 600 KB).
- Fix: an address that has never been read is not yet the town's feed. Keep "its source is no longer read" for events that still carry the `moved` mark at the end of the daily run, and let the review page say so. Alternatively, Assel accepts it and the proposal says to check the dashboard after pasting. A separate question for her: should an ordinary outage of several days also ask the editor?

## MINOR

### m1 - OpenStreetMap switched off and on again: every place is missing for up to a week
CONFIRMED, INTRODUCED. `pipeline/run.ts:186`: `heard` now stops for every source without `facts`. That was meant for web pages, but OpenStreetMap has no `facts` either.
- Steps: with the proposed settings, the owner switches `osm-playgrounds` off for a week or more, switches it on, and presses "Read the sources now", as `docs/ADMIN.md` suggests after a change in config.
- V1: `"waiting":3,"reasons":["(none)"]` on the same day, the next day and the sixth day after; back on the eighth. ff30a70 has them back at once. The night job alone is fine, because its first call clears the question before the second call reads the places.
- I made that line skip only web pages, in a copy: V1 is then as before.
- Fix: stop early for web pages only.

### m2 - A place from OpenStreetMap is taken for an event of the town hall
CONFIRMED, INTRODUCED. `pipeline/run.ts:96`: any source with `facts` counts as the feed, and a place that was missing once gets the mark "gone" in `facts`.
- Steps: a museum is missing from OpenStreetMap in one reading. The owner changes the OpenStreetMap address or switches it off. Later the museum is listed again.
- V2: it is published, and the next morning it is taken off with "its source no longer lists it" (sources `/a`, `/osm2`). It was still off eight days later. ff30a70 keeps it public.
- Fix: decide what is the feed by the kind of source, never by the "gone" mark.

### m3 - Deleting a web page's block, or changing its address, asks again about events an editor decided on
CONFIRMED, INTRODUCED. `pipeline/run.ts:96` and `:262-267`: a page that is no longer in the file counts as an old feed address, and its empty decision overwrites the one of the feed.
- Steps: a `type: web` source is on. An editor publishes an event that both list. The owner deletes the web block.
- V3: off the site, "changed at the source after you decided: only the text is different", although the town hall changed nothing. ff30a70 keeps it public. Only *switching off* the web page is fine.
- Fix: count only addresses that were a feed, and never let another page's decision replace the feed's.

### m4 - One change of category takes every event off, without a word on the dashboard
CONFIRMED. INTRODUCED for events an editor decided on, PRE-EXISTING for the others. Proposed settings only. `pipeline/run.ts:357-358` and `:420-422`; the guard against a broken feed (`:221`) does not count them.
- Steps: the town hall renames "Infantils", or leaves the category empty for one morning.
- V7: 12 public, then 0, dashboard `ok`. Events nobody decided on return by themselves. The editor's 12 do not: "changed at the source after you decided, and back again", one by one. So "coming back asks nothing" is true only when the editor had answered in between.
- Nobody goes to a wrong place, but the map is empty.
- Fix: use the same guard as for missing events. When most events leave the filter at once, change nothing and show an error.

### m5 - Listed a day late at the new address: an event of an editor waits without a reason
CONFIRMED, INTRODUCED. `pipeline/run.ts:186` removes "no longer lists it" and nothing replaces it. V5: `"status":"pending","issues":[]`, and it stays off. ff30a70 says "is read again; publish it if it still takes place". An event that was dropped at the same address does get a reason. Fix: ask "the source had taken it off and lists it again" here too.

### m6 - The editor is not told that the feed has the same event at another time
CONFIRMED, PRE-EXISTING; it matters more now that the editor is the only check. Needs a `type: web` source.
- V13b: the feed moved "Contes" from 11:00 to 17:00. The draft from the web page (11:00) says only "read from a web page, not from the town hall's feed". An editor who publishes it shows both times.
- V9: the other order. The editor published 11:00 from the web page, then the feed lists 17:00. Both are public and nothing is asked.
- It is MINOR because an editor vouches for the time, and two showings in one day do happen.
- Fix: when a title and day are the same but the time or place differs, say so on the draft from the web page.

### m7 - An editor who publishes while the job first reads a new address loses that decision
CONFIRMED, PRE-EXISTING. `pipeline/run.ts:129-134`: the editor's draft comes back with the old address, so the end of the same run finds its source "no longer read". V6: off the site, on both versions. `docs/ADMIN.md` says a pressed button wins over the job. It takes the same few seconds on the morning of a change. Fix: give a draft that is taken over the new address too.

## What the commit claims
| Claim | Result |
|---|---|
| What was read and decided at the old address counts at the new one; the same text asks nothing | [Certain] True for published, corrected, refused and confirmed events and an answered second entry (gate; round 13 T5, T8; W1). Exception with a web page: m3 |
| What the new address does not list goes off and waits | [Certain] True once the address can be read (T14, V5). Before that: M1 |
| It does not count as "suddenly missing" later | [Certain] True (gate; fails when reverted) |
| In a town with a feed, also one switched off, a web page never publishes itself | [Certain] True (V13). With the feed block *deleted*, it does; the claim does not cover that |
| A web page changes nothing in an event the feed knows, except the question | [Certain] True in eight states: public by the job or by an editor, waiting, cancelled, refused, dropped, dropped and published, feed off (V8). On ff30a70 it overwrote the price, text and link |
| A notice stays named after a web page was read, also with the feed off | [Certain] True (round 13 T3, T3b) |
| Feed off: its events go to the editor even if a web page lists them | [Certain] True (gate; fails when reverted) |
| An event that leaves the category is asked about, also an editor's; coming back asks nothing | [Certain] The first half is true (V10, T6). The second only after an answer: m4 |
| An old second feed block does not keep past events in the queue | [Certain] True (T7) |
| The owner's decisions are recorded | [Certain] The text is in both documents. I cannot check that it is what Assel said |

[Certain] Both MAJORs of round 13 (M1, M2) and its three MINORs give the right result when its probe runs on deaa67f.

## Notes, not findings
- [Certain] When the file one day has two towns, changing the feed address of the second gives its events to the first town's feed (V14: source `/a`). They go off and wait, so nobody is misled. Today there is one town. `pipeline/run.ts:257-262`.
- [Certain] An event missing at the new address waits as "pending", so the editor gets the question but not the tick "I checked with the organiser" that a dropped event at the same address needs. Its old text stands under the new address.
- [Certain] In round 13's U3, three second showings of family films went off with the first one, because the made-up cancellation gives no time. That follows Assel's rule of 28 December.

## Checklist
| Item | What I ran or read | Result |
|---|---|---|
| 1 Private stays private | Diff | [Certain] Fine. No party, plan or family page or route in the range |
| 2 Ids are public | X3 | [Certain] Fine. A draft id without the key gives 404 on the page and on publish, and its item page is 404 |
| 3 No child data, cookies, location | Diff | [Certain] No new field or cookie. The conflict in features 18-20 still waits for Assel |
| 4 Photos | Not touched | Gate only |
| 5 Host and admin areas | X3 | [Certain] Review page, publish and job give 404 without the key. Host pages not touched |
| 6 Party storage | V11: nine kinds of family documents through a new address, a web page, no feed and eleven months | [Certain] Identical. No party file changed in `ef2ea32..deaa67f` |
| 7 live-party.test.ts | `git diff`, both ranges | [Certain] Empty; it passes |
| 8 Ordinary use loses nothing | Diff | [Certain] No answer code changed |
| 9 Deletion promises | Diff | [Certain] The cleanup is not touched |
| 10 features and config | `git diff`, both ranges | [Certain] Empty |
| 11 Steps not weakened | `git diff` | [Certain] `tests/steps` is unchanged. Two unit tests were removed; each has a new version with the new rule. The first is the one that protected against M1 |
| 12 Failing test first | 20 parts reverted, see below | [Certain] 15 of 20 make a test fail. Five have no test |
| 13 Values from config | Diff | [Certain] No new limit in code |
| 14 Test hooks | Diff | [Certain] Not changed |
| 15 AI output | Diff, V8, V13 with a made-up answer | [Certain] Validation unchanged, no model called, and web pages now wait for the editor |
| 16 Gate | See the top | [Certain] **Met** |
| 17 No lost updates | Reading, V6 | [Certain] Writes still check what was read. See m7 |
| 18 Phone | X2: review page at 320 px, light mode, two new questions | [Certain] No sideways scroll, no serious axe problem once the page has faded in. No public page changed; the new texts are for the editor, in English as before |

**From one version and config to the other.** [Certain] W1: ff30a70 wrote drafts from the saved real agenda and an editor decided on 17. deaa67f read them with today's config (9 public, all from the editor) and with the proposed one (45 public, 3 waiting for a location). No decision changed, no new question, and the second morning was quiet. Round 13's U1 over November drafts gives 59 public, none different from the feed. V12: to the proposed settings and back, and a cancellation is still noticed.

**Random days.** The builder's probe with my seeds 7, 99, 2024 and 31337: 3,136 days, no broken rule. It never lets a *new* address fail and then checks what is public, and it has no OpenStreetMap, so it cannot find M1, m1 or m2.

### Fixes I reverted to see a test fail
One at a time, each in its own copy, with `after-publishing.test.ts` and `gather.test.ts` (167 tests).
- **A test fails (15):** the feed as one source; asking about what the new address does not list; not counting it again; a new event from a web page waits; a waiting one keeps waiting; a web page changes nothing; the question when the feed dropped it; keeping the feed's text after a web page; the notice while the feed is off; leaving the filter; coming back; off although a web page is on; keeping the feed's text in the daily job; moving the decision; telling a web page from the feed.
- **Nothing fails (5):** a web page does not answer the feed's questions (the line that causes m1); clearing "no longer read" when it is gone; moving the text the editor read; "also a feed that is switched off" for new events from a web page; leaving other towns alone. V13 shows that the fourth works.

## Limits of this review
- Chromium only. The browser probe used settings like the proposed ones, with a fake feed.
- The answers of the model are made up. No web page was read and no model was called.
- The job was not timed on Netlify or run against Blobs. What the live store holds comes from the brief.
