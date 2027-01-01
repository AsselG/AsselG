# Independent review rounds

This log is kept by the coordinator, following `.claude/skills/independent-review/SKILL.md`. A range
counts as **cleared** only when its last round meets the stop rule. Accepting or rejecting a finding
is Assel's decision. Where a row says "proposed", she hasn't decided it yet.

**Last cleared commit: none yet.**

| # | Date | Reviewer session | Range | Report | Verdict |
|---|---|---|---|---|---|
| 1 | 2026-12-20 | session_01Q95RvPjFDCkkMusy3z7wNf | features 18–20 and fixes up to 0a2643f | branch `claude/independent-review-2026-12-20` | 1 BLOCKER, 11 others |
| 2 | 2026-12-22 | session_01Q95RvQvZdpwnRP8pdr4rht | 0a2643f..d2e94aa, plus 908d978, c90df60, 764e011 | branch `claude/independent-review-2026-12-22` | 908d978 safe; MAJORs open (see below) |
| 3 | 2026-12-28 | session_01Q95RvS5rFpz4Ej27KMvQfR | 0a2643f..0d72b38 | branch `claude/independent-review-2026-12-28` (e2848a8) | FIX BEFORE REMINDING FAMILIES: 0 BLOCKER, 1 MAJOR, 7 MINOR |
| 4 | 2026-12-28 | session_01Q95RvTYh4ysL6u6yQsop7k | 0d72b38..d4fc84d | branch `claude/independent-review-2026-12-28-round4` (7d796b2) | d4fc84d FIX BEFORE DEPLOY, live page FIX BEFORE NEXT SHARE: 1 BLOCKER, 1 MAJOR, 7 MINOR |
| 5 | 2026-12-28 | session_01Q95RvPrJsXdfWJ88wWvF86 | d4fc84d..586cc01 | branch `claude/independent-review-2026-12-28-round5` (2cfbc67) | not safe to deploy: 0 BLOCKER, 2 MAJOR, 3 MINOR |

## Round 1: what happened to each finding
| Finding | Outcome |
|---|---|
| 1 Notes readable with a copied guest id (BLOCKER) | fixed in 404979c, **reopened** by d2e94aa, fixed in 0d72b38 (the rule changed: the public page never renders a stored note) |
| 2 Photo cleaner kept hidden pictures and blocks | fixed in 8d32158 |
| 3 Old groups/plans read back empty | proposed: rejected, because production has no `group:`/`plan:` keys (checked 20 Dec) |
| 4 Features 18–20 contradict feature 08; specs written by the builder | **Assel to decide** |
| 5a Test hooks could run on Netlify | fixed in 9735895 |
| 5b Deploy previews share the store | proposed: rejected, because the site is not linked to a repo and all deploys are production (checked 20 Dec) |
| 6 Anyone with the link can change another family's answer | proposed: accepted until the party is over; revisit when parties and playdates are merged |
| 7 Question over the limit reported as sent | fixed in 0d72b38 |
| 8 Cleanup runs in one request | fixed 28 Dec: stops in time and goes on from there |
| 9 Hard-coded limits | **waits for Assel's config change** (see the end) |
| 10 A fix without a failing-first test | accepted; every fix since has one |
| 11 The daily cap is read-modify-write | fixed 28 Dec |
| 12 Coverage gaps; two host phones overwrite each other | fixed 28 Dec |

## Round 2: what happened to each finding
Assel asked on 28 Dec to fix all findings. "Fixed" below means built and tested; **not deployed** until a round clears it.
| Finding | Outcome |
|---|---|
| 1 Admin key could be guessed from a guest cookie | fixed: the site signs with its own random secret (`secret:guest`), never the admin key. The current key was tested without showing it: over 20 mixed characters, no plain words, so guessing is impractical. Changing it stays advisable because it was once in `?key=` addresses |
| 2 A typed note is lost after a form error, and the page says the host has it | fixed: the form is checked before sending and keeps everything; without JavaScript the page says the answer was not sent |
| 3 764e011 can undo a cancellation | not used: production has no old-shape groups or plans (checked again 28 Dec) |
| 4 Anyone can remove or replace a note | narrowed: notes are only added, and only the phone that answered last can remove them. The address after answering no longer carries the child. Anyone can still change status and food (round 1 #6) |
| 5 "Host still has it" after removing | fixed: says removed, or not removed and why |
| 6 Hidden data in JFIF, Adobe and WebP frames; smoke check blind to it | fixed, with c90df60 |
| 7 Sideways photos, missing end marker, empty WebP | fixed |
| 8 Two phones at the same moment lose the note | fixed: conditional writes, no change to what is stored |
| 9 Two crashes (`?err=constructor`, accented admin key) | fixed |

## Round 3: what happened to each finding
| Finding | Outcome |
|---|---|
| M1 A second parent's note replaces the first | fixed with a changed rule. The reviewer's fix (add unless it is the family's own phone) would still lose the note when the second parent writes twice, so notes are **always** added |
| m1 Answer shown as "answered by" the wrong parent | fixed: the name is kept only for the phone that answered last |
| m2 Same-moment race | fixed (round 2 #8) |
| m3 Signature not covered by a browser test | fixed: posing with a copied id must not offer to remove notes |
| m4 Old cookie shows later adults count | fixed: the cookie stops counting when another phone answers |
| m5 Data inside allowed JPEG blocks | fixed: blocks are cut to size, and profiles naming a device are dropped |
| m6 Sideways photos under 1 MB | fixed on the phone and on the server |
| m7 Test gaps | fixed: restart markers, clock cookie, pipeline clock, real answer route |
| Help text on questions | fixed: says that everyone sees the question once it is answered |

## Round 4: what happened to each finding
Assel asked on 28 Dec to fix all of them. B1 was the third leak around the same notes, so the rule changed again. It now reads:
**nothing the sender gets back depends on what is private, and a form may only erase what it showed.**
| Finding | Outcome |
|---|---|
| B1 "Does not fit" told strangers that a note exists, its length, and when a guess was right (BLOCKER) | fixed: every note is accepted and the reply is the same with or without a stored one. After 100 notes for one child, some in the middle are left out and only the host is told |
| M1 A form that did not show brothers, sisters and adults erased them (MAJOR) | fixed: the form shows brothers and sisters (they are public) and says which it showed. The ones it did not show stay. An empty number of adults keeps the earlier one |
| m1 Double tap drops the parent's name | fixed: one tap goes through, and the server recognises the same answer sent again. The text about removing notes no longer claims to know why |
| m2 No confirmation without cookies | fixed: a thank-you without the name, for two minutes |
| m3 A repeated earlier note was dropped | fixed: only the same note twice in a row counts as a repeat |
| m4 Names with dots or digits were refused only after sending | fixed: same rule in the browser, and a message that says which signs are allowed |
| m5 Loosened assertion | fixed: the whole host row is compared again |
| m6 Sideways photo on the phone not tested | fixed: browser test on the file the form sends |
| m7 New limits not in config | read from config when the lines exist (see below) |

## Round 5: what happened to each finding
Assel asked on 28 Dec to fix all of them. M1 and M2 are one mechanism: the adults field sometimes showed a stored value and
sometimes a made-up 0. The rule now: **the public form never contains a private value or a made-up one; empty means "not said"**.
| Finding | Outcome |
|---|---|
| M1 Anyone could read how many adults a family brings (MAJOR) | fixed: the field starts empty for everyone, the phone that answered last included |
| M2 A second parent's untouched 0 erased the number (MAJOR) | fixed by the same change; browser test with fresh phones |
| m1 Parent's name lost for families coming back after the deploy | the form says to write it each time. The name is not kept for an old cookie, because that cookie proves nothing (round 3 m1). The test's title and check were corrected |
| m2 Switching to another child carried the first child's answer over | fixed: those answers are emptied, the note being written stays (needs JavaScript) |
| m3 Privacy page left out adults, classes and a useful contact | adults and classes added in three languages. The contact waits for Assel |

## Round 6: ef2ea32 cleared and deployed
28 Dec 2026, deploy `6b3236ea9b0b3e924bffe1e8`. Smoke script, note probe (19 guest ids, 0 notes) and `/api/health` passed on the live site.
The two serious findings (L1, L2) were about the version it replaced. Of the four small ones in ef2ea32:
| Finding | Outcome |
|---|---|
| N1 The adults help says "leave it empty if nobody stays", but empty keeps the old number | fixed after ef2ea32 (text in three languages, checked in the browser test); not live yet |
| N2 After a "no", empty does not bring the old number back | open |
| N3 Another child, leave, Back, first child again: the sister is removed | open |
| N4 Changing the child before the scripts load carries the first child's answers over | open |

## Round 7: b55b1e9 not cleared, nothing deployed
28 Dec 2026, `ef2ea32..b55b1e9`: 0 BLOCKER, 8 MAJOR, 5 MINOR. All 8 reproduced (M1-M6 by failing tests, M7-M8 read in the code). Assel asked
to fix all 13. The rules now: **an event is its number, not its title; "cancelled" is a message, not a missing event; only published drafts are
public; what changed while the job ran is left alone.** Tests: `tests/unit/after-publishing.test.ts`, `tests/ux/plan.spec.ts`.
| Finding | Outcome |
|---|---|
| M1 Cancelled events stay when many are cancelled, or another feed is down | fixed: handled before the guard; only the page that cancelled can take it back |
| M2 Other words, or said in the text or place | fixed: title removes it; text or place ("Avís (date): ...") sends it to the editor |
| M3 A running event of several days cannot be withdrawn | fixed: counts until its end |
| M4 A new title undoes the editor's decision | fixed: the feed's number; day, time or place changed after a correction asks the editor. Without a number, title + time + place as before |
| M5 A click during a run is overwritten | fixed: drafts and items are written only if unchanged since they were read |
| M6 Reject leaves a public event public | fixed, and each run removes any public item whose draft is not published |
| M7 A plan does not say its event was withdrawn | fixed, also on the event's own link; the plan shows the event's current time |
| M8 The plan form proposes today 10:00 | fixed: the event's own days and time, also enforced when sent |
| N1 Unreadable hours count as open; residents-only and paid playgrounds | fixed: "not specified"; residents-only left out; paid ones are not public spaces |
| N2 Copy not used when robots.txt is refused too | fixed |
| N3 Events of a switched-off source are never withdrawn | fixed: those that published themselves go to the queue |
| N4 Shared pins far from their point | fixed: one pin with a number until zoomed in |
| N5 Values in the code | read from config when present; lines proposed in docs/proposals/22 |

## Round 8: ac2ecaa not cleared, nothing deployed
28 Dec 2026, `b55b1e9..ac2ecaa`: 0 BLOCKER, 3 MAJOR, 9 MINOR. Reproduced here with the reviewer's probes: M1-M3, m2, m3, m5-m8. m1: feature 17
run 3 times with 2 workers, 5 of 12 failed. m4 and m9 not rerun. Assel asked to fix all 12.
The three MAJORs share one cause: **an editor's decision is not tied to what the source said when they decided.** Now every decision keeps
what each source said at that moment (`Draft.decided`), and any difference later asks the editor again.
| Finding | Outcome |
|---|---|
| M1 Publishing from an old page | fixed: the page carries a mark of what it showed; if the draft changed, nothing is saved. Drafts without stored facts are asked once more |
| M2 A second notice in the text is ignored | fixed: the text itself is compared once it mentions a change |
| M3 A decision is forgotten when the event moves to a later day | fixed: past only when it is past for every source, and not on a day the feed could not be read |
| m1 Gate fails: shared numbers in the test feed; half-written files | fixed: the scenario's own numbers; only finished files are read. Features 07 and 17 repeated 4 times: 36 of 36 |
| m2 Reinstated event stays hidden | fixed; an editor can also publish it after confirming |
| m3 Two identical entries merged | fixed: two numbers in one feed are two events |
| m4 Number pin 36 px | fixed: tap area 44 px. Single pins stay 30 px; the list has everything |
| m5 Editor's events of a switched-off source | fixed: asked once |
| m6 Day corrected to a later one | fixed |
| m7 Words for cancelled | added; nothing extra matches in the 254 events of the real agenda |
| m8 Plan for an event that is over | fixed: refused on the page and the server |
| m9 A protection without a test | test added; it fails with the protection off |

While fixing, the reviewer's random days showed one new fault of mine (refused, then cancelled, then published without a warning): fixed, with a test.
Then 1,000 random days with overlapping runs and clicks: no broken rule.
Tests: `tests/unit/after-publishing.test.ts`, `tests/ux/editor.spec.ts`, `tests/ux/plan.spec.ts`.

## Round 9: ffa7d47 not cleared, nothing deployed
28 Dec 2026, `ac2ecaa..ffa7d47`: 0 BLOCKER, 5 MAJOR, 7 MINOR; gate green. Reproduced here with the reviewer's probes: M1-M5, m1-m6.
m7 (number pins overlap in the first view) not rerun. Assel chose three rules instead of more special cases, and asked to fix all 12.
M1 the review page fills in the old time when asked again; M2 no time in the feed, taken off on the last evening; M3 decision forgotten after a
postponement without a new date; M4 switching off the only source asks nobody; M5 changes announced in other words.
The three rules: **any change in the town hall's entry after a decision asks again; the review page shows both versions and one must be chosen;
decisions are remembered for months.** Accepted with it: a corrected typo also takes a decided event off until the editor looks, and events nobody
decided on follow the town hall by themselves, except when the text announces a change.
| Finding | Outcome |
|---|---|
| M1 Asked again with the old time filled in | fixed: "the source now" next to the draft; the page and the server refuse without a choice |
| M2 No time in the feed, taken off on the last evening | fixed: without a time it counts until the end of its day |
| M3 Decision forgotten after a postponement without a date | fixed: kept 180 days (`keep_decisions_days`), out of the queue meanwhile |
| M4 Switching off the only source | fixed, also when the source is deleted from the config |
| M5 Changes announced in other words | fixed by rule 1 for decided events; more words for the others, nothing extra in the 254 real events |
| m1 Warning lost after one confirmation | fixed: the confirmation is stored apart; taking off removes it |
| m2 Cancelled events cannot be found | fixed: list "Taken off by the source"; one published from there stays until the source says something new |
| m3 "Save draft" on a published event | fixed: only Publish, with a note that families see it now |
| m4 A second entry that arrives cancelled takes the first off | fixed |
| m5 Cancelled in two feeds, one drops it | fixed: the editor is asked |
| m6 Changed point on the map | fixed, from about 100 metres |
| m7 Number pins overlap | fixed: a number pin takes in what it would cover |

The reviewer's random days with five seeds (3,325 days, 6,650 presses of the editor's buttons): no broken rule.
Tests: `tests/unit/after-publishing.test.ts`, `tests/unit/spread.test.ts`, `tests/ux/editor.spec.ts`.

## Round 10: 17435cc not cleared, nothing deployed
28 Dec 2026, `ffa7d47..17435cc`: 0 BLOCKER, 4 MAJOR, 8 MINOR; gate green. The five MAJORs of round 9 are closed. Reproduced here with the
reviewer's probes: M1-M4, m1-m6. m7 and m8 not rerun before fixing. Assel asked to fix all 12, and decided m6: take it off and ask.
| Finding | Outcome |
|---|---|
| M1 The "Known place" list wins over the place the editor typed | fixed: the list counts only when changed; list and fields both changed: nothing saved. Also new: a new name on the old point needs a tick |
| M2 With a word filter, a renamed event counts as gone | fixed: the words decide only about new events; undecided and out of the filter: the editor is asked |
| M3 Without a time, a changed last day is not shown | fixed, and in the source text; the clock time an editor filled in stays |
| M4 An open page misses a second change of the last day or the point | fixed: the source's fingerprint is in the page's mark |
| m1 Moved point: both choices read the same | fixed: distance, coordinates and a map link |
| m2 Only the text changed, nothing says so | fixed: said, a notice is named, the new part is highlighted, removed text is listed |
| m3 "And back again" when it did not go back | fixed: saving answers the question |
| m4 "Not published" while families see it | fixed: nothing is stored, and the page says so |
| m5 Events of a deleted source stay in the queue | fixed |
| m6 Cancellation written as a second entry | the first goes off and the editor is asked, once |
| m7 Dark mode contrast of highlighted text | fixed, with a test (at least 4.5) |
| m8 Five parts without a failing test | tests added; each seen failing with its part removed |

Found while fixing, also fixed: typing a value and choosing the source's version at once lost the typed one; an event could be published without a
day or ending before it starts; an address with or without "www." is now the same site for the event numbers (from the review's limits).
The reviewer's random days with five new seeds (3,430 days, 6,860 presses): no broken rule. Real agenda, both settings: every public event matches the feed.
Tests: `tests/unit/after-publishing.test.ts`, `tests/ux/editor.spec.ts`.

## Round 11: eb1c35e not cleared, nothing deployed
28 Dec 2026, `17435cc..eb1c35e`: 0 BLOCKER, 3 MAJOR, 2 MINOR; gate green. The four MAJORs of round 10 are closed. All five reproduced here with the
reviewer's probes. Assel asked to fix all five.
| Finding | Outcome |
|---|---|
| M1 The "second entry says cancelled" warning is overwritten the next morning (introduced in eb1c35e) | fixed: each kind of question replaces only itself; whenever an event goes to the editor, all open warnings are listed |
| M2 A first address typed on the old map point is not questioned (left out on purpose in eb1c35e, wrongly) | fixed: every partial change of name, address, town or point needs the tick |
| M3 A feed that is no longer read is shown as "The source now" | fixed: forgotten when another page lists the event; otherwise the page says that it is no longer read |
| m1 "And back again" when only one of two feeds went back | fixed: only when every page did |
| m2 Age 18 or more, or a price above 500, dropped without a word | fixed: refused and said; ages up to 99 are accepted |

Found while fixing, also fixed: a notice in one feed was wiped by the other feed, so the event stayed public; when two feeds named another time, the
last one read won; a new start day kept the old end; a refused event did not mention a later cancellation; the source's place did not bring its town.
On a small phone the review page cut off the start time: fixed. Also: a deleted feed was still "now" when the other could not be read that morning, and a deleted feed that had said "cancelled" counted as taking it back.
Own random days (`probes/builder-random.mts`): two feeds that disagree, are down, are deleted and come back, second entries, notices. Its first runs
found three of these gaps; after the last fix 3,808 days without a broken rule. The reviewer's random days with five new seeds: no broken rule.
Tests: `tests/unit/after-publishing.test.ts`, `tests/ux/editor.spec.ts`.

## Round 12: 6607787 not cleared for the proposed settings, nothing deployed
28 Dec 2026, `eb1c35e..6607787`: 0 BLOCKER, 4 MAJOR, 5 MINOR; gate green. The three MAJORs of round 11 are closed. The reviewer calls it safe with
today's settings (one feed, nothing publishes itself). Not deployed: the condition was that nothing serious is open. Assel chose one feed instead of
more rules for two, and asked to fix the rest.
| Finding | Outcome |
|---|---|
| M1 A feed that was down puts the old time back over a move | cannot happen: one feed per town; a second one is not read and shows an error |
| M2 The page an editor relied on drops the event, nobody is asked | the same; and when a web page still lists it, it goes off and the editor is asked |
| M3 A warning ends when the feed that raised it drops the event | the same; a web page read by hand does not publish it again either |
| M4 New feed address: a return to the first time is not asked | fixed: a new page must say what an editor saw, not what the event was first called |
| m1 A second, cancelled entry with a similar title | Assel: the same day and one title contains the other: off, and ask. Not when Kiddu already knew the entry as its own event at another time or place |
| m2 After a feed was off for a day, no reason is shown | fixed; what nobody decided on is back the same morning |
| m3 Long texts are cut without a word | fixed: untouched texts stay whole, too long ones that are typed are refused |
| m4 A new name and point leave the old town | fixed: needs the town or the tick, also for an event that had no point. A place from the list brings its town |
| m5 The old end is only checked for events of one day | fixed: any event with an end, both directions, with a tick |

Removed, because nothing can reach it any more: the comparison of two feeds, and the rule for a cancellation that one of two feeds drops, with their tests.
Found while fixing, also fixed: a second entry that was answered is named again while it is listed, and is news when it comes back; a change of address
the day after an event asked about what was over; a waiting notice was lost when the feed was switched off; a refused event did not say that the town hall
had dropped it since. Each fix was taken out in a copy to see its test fail.
Real agenda (`probes/builder-switch.mts`): one feed gives the same as two, 70 public and 3 without a location; after the change of settings every decision stays.
Own random days (`probes/builder-random.mts`, rewritten for one feed that changes address, is down or switched off): 2,352 days, no broken rule.

## Round 13: ff30a70 safe with today's settings, two MAJORs open; deployed with today's settings
28 Dec 2026, `6607787..ff30a70`: 0 BLOCKER, 2 MAJOR, 3 MINOR; gate green. The four MAJORs of round 12 are closed. The reviewer calls it safe to deploy with
today's settings, and with the proposed ones as long as the feed block is replaced in one edit and web pages stay off. The condition was
that nothing serious is open, so Assel was asked, and said yes to deploying ff30a70 with today's settings before the fixes. All five were reproduced here first.
Deployed 28 Dec (`6b32b94327bbc2a0999044c5`): health, party script, note probe (19 ids, 0 notes) fine; the 16 family records are byte for byte the same.
| Finding | Needs |
|---|---|
| M1 Published while its feed was off, then dropped by the feed at its new address: stays public | a feed switched off, and on again at another address |
| M2 A web page read by hand publishes what the feed had dropped, announced or moved | a `type: web` source switched on, and auto-publish |
| m1 A new address asks again about an event confirmed although "cancelled" | another address |
| m2 An event an editor decided on leaves the category for children without a question | the proposed settings |
| m3 The old feed block left in the file as a second one: its past events stay in the queue | two feed blocks switched on |

The builder's random days find M1 with `SEED=13`; the two seeds run before the commit did not. Proposed: the feed of a town is one source whatever its
address (M1, m1, m3), and an event from a web page always waits for the editor (M2).

Fixed after the deploy, tests first (15 failed before): the two rules above, and an event that leaves the filter of its feed is asked about also when an
editor published it (m2). What a new address does not list goes off and waits in the queue; before, it was not noticed.
Found while fixing, also fixed: those waiting events counted as "suddenly missing" every next morning, which would have kept a cancelled event on the site;
and a notice was not named again when a web page had been read since. Two fixes without effect were removed again. Every other one was taken out in a copy to
see a test fail. The random days now also read a web page by hand that may be behind: that is how the second one was found.
Gate: 334 unit tests, 155 browser tests. Random days with seeds 1, 13 and 4242: 3,160 days, no broken rule. The real agenda gives the same as before.
Not deployed: needs a fresh review.

## Round 14: deaa67f safe with today's settings, one MAJOR open, not deployed
28 Dec 2026, `ff30a70..deaa67f`: 0 BLOCKER, 1 MAJOR, 7 MINOR; gate green. The five findings of round 13 are closed. The live version ff30a70 is safe to keep.
Reproduced here on both versions with the reviewer's probe. Six of the eight were introduced by deaa67f. No fix started; Assel decides.
| Finding | Needs | ff30a70, the live version |
|---|---|---|
| M1 A new feed address that cannot be read: events stay public, nobody is asked | another address, with a mistake in it | asks the first morning |
| m1 OpenStreetMap off and on again: places missing up to a week | switched off for days | fine |
| m2 A place that was missing once is taken for an event of the town hall | another OpenStreetMap address | fine |
| m3 Deleting a web page's block asks again about decided events | a web page source | fine |
| m4 The category is empty for one morning: every event goes off, nothing on the dashboard | the proposed settings | the same, but not for events an editor decided on |
| m5 Listed a day late at the new address: waits without a reason | another address | gives a reason |
| m6 The editor is not told that the feed has another time | a web page source | the same |
| m7 Published while the job first reads a new address: the decision is lost | another address, the same seconds | the same |

Cause of M1, m1, m2 and m3: deaa67f guesses from the stored facts which source is the feed. Proposed: store the kind of source, and keep "its source is no longer read"
until the new address has answered once. The live version with the proposed settings on the agenda of 28 Dec: 70 public, 3 without a location, as before.

## First morning run on the live site: failed
29 Dec 2026, 05:23 in Sant Cugat, ff30a70: three attempts within a minute, each "fetch failed" for the town hall's feed. The job had never read the feed from Netlify's
servers before; the run of 15 November and every probe ran elsewhere. Nothing was changed: 22 drafts (14 over), 0 published, the 16 family records are the same,
health and the party script are fine.
- Not the cause: the feed (200 from another network minutes later), its certificate (complete, trusted by Node 22), a server that does not answer (too fast).
- Likely: the town hall's server refuses connections from Netlify's servers (`us-east-2`). Possible: a short outage at that time. "Read the sources now" during the day tells them apart.
- Gap: `pipeline/fetch.ts` drops the reason behind "fetch failed" (`error.cause`), so neither the dashboard nor the logs show it.
- Until the job can read the feed, no real events on the live site: nobody would notice a cancellation.

Later that day: "Read the sources now" at 09:13 failed the same way, so Netlify's servers are refused. Assel said yes to reading the feed from the Claude cloud
environment, now and every morning (`scripts/morning-read.sh`, scheduled task "Kiddu morning reading"). First reading 09:18: 34 events listed, 26 new, 14 past
drafts removed, nothing published, the 16 family records the same. Tried on a copy of the queue first, also without a connection (reports FAILED, changes nothing).

## First real events on the live site
29 Dec 2026: Assel reviewed the 34 events in the queue and asked to publish them. 33 published at 09:31 with the function behind the editor's button, each only if it was
still what had been reviewed; tried on a copy first, with the next reading after it (nothing changed). The 16 family records are the same, the party script is fine.
Left in the queue: "El nostre refugi galàctic" (18 April, no place), an empty second entry of a show that is published, at the Teatre-Auditori Emma Vilarasau.

Same day, 16:11: d3d274c deployed (`6b33cd72f852e3f6bb1a86c9`): ff30a70 plus only `config/site.yaml` (Assel: no example data) and `config/sources.yaml` (the two blocks of
proposal 22, edited at Assel's request). `auto_publish` stays off: an editor approves everything. Gate on d3d274c: 313 unit, 155 browser tests. Not deployed: the fixes of
deaa67f (round 14, one MAJOR open). The feed listed 62 events, 28 new; Assel asked to publish all real events: 24 published, 57 public, the four parades included.
Waiting: two showings that had started, two without a location (Plaça dels Rabassaires, Mercat de Mira-sol), and the empty second entry. The 16 family records are the same.
From now on the version that is live is in `docs/LIVE_COMMIT`.
16:38: Assel asked to publish the 19 places as well. Read with the site's own places job from the copy of 29 November (OpenStreetMap refuses this environment), rehearsed on
a copy of the store, 19 published: 57 events and 19 places are public. From 30 December they say "may be out of date", and they disappear after 27 February unless
the copy is refreshed or the site reaches OpenStreetMap itself.

31 December: Assel asked to find the two Royal Page locations and publish them. Points from the town hall's own directory (grid coordinates, checked against four known places):
Plaça dels Rabassaires 41.48362, 2.06614 (its entry for number 2 of the square) and Mercat de Mira-sol 41.46959, 2.06241 (Plaça d'Ausiàs March, 1). Rehearsed on a copy with a
full comparison against the feed of that day: both stay published. Public: 59 events and 19 places. Only the empty second entry of "El nostre refugi galàctic" waits.

31 December, later: Assel asked to fix the refresh of the 19 places. Overpass refuses the site's servers (HTTP 406, then a timeout, every morning) and resets connections from the
Claude environment; so does Geofabrik. Now `scripts/read-places.mts` (part of the morning script, every 6 days) applies OpenStreetMap's daily change files from its open data on Amazon.
The first version would have taken off three real places that were only drawn again in December (Plaça de la Vila, Parc de Can Bernet, Parc de l'Arborètum); the final one follows them.
Gate: 345 unit, 155 browser tests. No change to the site itself, no deploy. First live reading: 33 days of changes, 19 places public, all checked 31 December. NOT yet reviewed in a fresh session.

**Round 15** (31 December, `deaa67f..357ac97`, report 34a8e8e): live website SAFE TO KEEP LIVE; the feed reading may keep running; the refresh of the places should not run on 6 January as it is.
0 BLOCKER, 1 MAJOR, 6 MINOR. Not cleared. Triage by the builder: M1 (drawn again, then removed within one refresh: stays public as "checked today") reproduced, both ways. It has not
happened to the live places: the five objects drawn again in December were still on the map on 31 December (checked in the 18 change files since the first one). m1, m2 and m4 confirmed in the
code.

**Fixes for round 15** (31 December, Assel: "Yes, fix it"): M1, m1, m2, m3, m5, all in `scripts/`, no deploy needed. m4 and m6 are in the website's code and wait for a deploy after the party.
- M1: the days are applied one by one, in order; a new drawing counts only while it exists. m1: another checked-in copy is the new start. m2: a failed refresh is really tried again the next morning.
- m3: a removed place is watched for `keep_decisions_days`; a playground drawn again within about 30 metres is the same one; the message names the park.
- m5: `tests/unit/read-places.test.ts` runs the real script on several mornings with made-up files; `morning-read.sh` writes to the live store only with `--live` (the scheduled task was changed first).
- Tests failed first for all five. The rehearsal on the real 33 days found a mistake of the first version of this fix that the tests did not see: Parc de Can Bernet, drawn again and corrected four
  minutes later, went off. It has its own test now, and the real days end in the same 90 map objects as the live copy.
- Also new: a file is read again when the connection breaks (it did, in a rehearsal), and a long catching-up (a new copy of the map) goes on the next morning instead of starting again.
- If a fresh review has not passed by the evening of 5 January, the refresh of the places is switched off (Assel agreed on 31 December).

**Round 16** (31 December, `357ac97..b16ed18`, report b38d651): live website SAFE TO KEEP LIVE; the morning script may keep running, including the refresh on 6 January. The five fixes do what they claim.
0 BLOCKER, 1 MAJOR (older than the range), 4 MINOR. Triage by the builder: M1 (a removed place stays public when the same name appears elsewhere in the same edit; the distance is never compared)
reproduced. The five places drawn again in December are where the site shows them (one lookup on 31 December: the centres are 3 to 95 metres apart). The reviewer advises against switching the refresh
off: then every removed place would stay public. Assel agreed on 1 January: it keeps running on 6 January, also when the next review is not finished.

**Fixes for round 16** (1 January, Assel: "Yes, fix them and start a fresh review"): M1, m1, m3, m4, all in `scripts/`, no deploy needed. m2 is corrected in `ADMIN.md`; its code waits for the party.
- M1: the same name counts only on the same spot (within about 30 metres of the old outline), whoever edited it; a point that moved more than about 100 metres is not the same place. When the file does not say
  where a new drawing is, the place goes off and is named. So no edit numbers are needed any more, and none are stored (m4).
- m1: a new copy of the map knows all numbers a place had; what it does not have is watched; a new copy is recognised by its content; every place that goes off is named.
- m3: when a file cannot be read, the days before it are kept; no file may take longer than the whole script has.
- Nine tests failed first.

**Round 17** (1 January, `b16ed18..408c4c6`, report 2ac54de): live website SAFE TO KEEP LIVE; the morning script may keep running, including the refresh on 6 January.
0 BLOCKER, 2 MAJOR (both older than the range), 4 MINOR. Triage by the builder: both MAJORs reproduced. M1 (a point that leaves the town on the day it was edited) needs a place that is a point: none of our
90 objects is one today. M2 (an outline moved far away keeps its old position) can happen on any day, because the daily files do not mention the outline, and a new copy of the map does not correct it; somebody has to
move a whole outline to another place, which is very unusual.
**Until M2 and m4 are fixed, do not deploy a new `data/osm-extract.json`.** Every finding waits for Assel's decision; nothing was fixed yet.

**Both MAJORs fixed on 1 January** at Assel's request, in `scripts/` only, so no deploy is needed (not reviewed yet):
- M1: the newest version of a point says where it is, also when it left our town. The same hole for the border of a group is closed too. The reviewer's random maps: 47 wrong places before, 0 now.
- M2: a place that a new copy has more than about 100 metres from where the site shows it goes off for one refresh, is named, and then waits for the editor. Many small moves count together.
- Known: a place that an editor changed by hand waits with its old position (see `ADMIN.md`); only the website's code can change that. After a refresh that stopped half-way, two more small moves can
  add up to about 200 metres instead of 100.
- **m4 is still open: no new `data/osm-extract.json` before the refresh of 6 January has succeeded.** m1, m2 and m3 wait for a decision.

## 1 January 2027: the page for other parents is live
640a5e8 deployed (`6b37c40ef1fff7d8fe1acfff`) at Assel's request: d3d274c plus only `/hola` (page, film player, texts, pictures, one helper in `lib/logo.ts`, tests).
Checked by the building session on that exact commit: types, 313 unit and 159 browser tests. No independent review of the page yet. After the deploy the party
check is OK and the stored records are the same as before. Still not deployed: the fixes of deaa67f (round 14, one MAJOR open).

## 1 January 2027, evening: the divided code is live
be35fce deployed (`6b37e49146bd49680c138773`) at Assel's request ("Merge and deploy"): the refactor into domain, ports and adapters, party code included, and with it the feed
changes of deaa67f. No independent review of the refactor or of the fixes for round 17 yet.
- **The MAJOR of round 14 is now in the live version.** It needs a new address of the feed in `config/sources.yaml`. So after changing an address: press "Read the sources now" and check
  that the dashboard shows the feed as read, without an error.
- Before: 471 unit and 159 browser tests. Live and new version side by side on a copy of the live events (78 public), four mornings with a cancelled, a moved and a missing event: the same.
- After: health and the party check OK; 63 pages, the live invitation included, the same as just before; the 16 family records have the same fingerprints. Nothing was sent through a form.
- Back to the version before, if needed: publish deploy `6b37c40ef1fff7d8fe1acfff` (640a5e8) in Netlify, and put 640a5e8 back in `docs/LIVE_COMMIT`.

## Round 18 (1 January 2027): what is live, reviewed after the deploy
Session session_01Q95RvSwMpJSrea8Ucs7Pkh, `408c4c6..be35fce`, report `2027-01-01-round18-independent-review.md` (5b9a42b). Website **SAFE TO KEEP LIVE**, morning script may keep running,
the refresh of 6 January included. 0 BLOCKER, 2 MAJOR, 4 MINOR. **Not cleared**: two MAJORs are open. The deploy went out before this round, against the rule in the skill; Assel was told afterwards.

| Finding | Checked by the coordinator | Outcome |
|---|---|---|
| M1 A place published with the form comes back with its old position after it moved in a new map copy | Reproduced with the reviewer's probe. All 19 live places were published with the form (the reviewer guessed otherwise), so it holds for every one. All 19 are outlines and the daily files carry no outline positions, so 6 January is not touched | fixed (not deployed). Until the deploy no new `data/osm-extract.json`, also not after 6 January |
| M2 A new feed address that cannot be read: cancelled events stay public and nobody is asked (round 14 M1) | Reproduced: 640a5e8 asks the editor, be35fce does not | fixed (not deployed), in another way than proposed: see below. Until the deploy do not change a feed address |
| m1 "1 coses per fer" on `/hola`; m2 today's events without a time missing in its list | reproduced | fixed (not deployed) |
| m3 two small findings of round 14, only after a change in `config/sources.yaml` | reproduced | fixed (not deployed) |
| m4 after 240 seconds the refresh of the places opens no new file | reproduced; nothing is lost, and 6 January needs about a minute | fixed (not deployed) |

The reviewer asked whether the party freeze was really loosened: yes, Assel on 1 January ("Party can be ignored ... We can do refactoring of all code").

**The fixes** (Assel, 1 January: fix all six, no deploy). Each has a test that failed before. (Corrected after round 19: one part, an old review page after only the position on the map changed, has no test.)
- M1: the run keeps where the map has a place. When that is 50 metres or more from the draft, the review page shows both positions and the editor has to choose, as for events.
- M2, the rule now: *a new address that is not read for a full day after the day it was first tried is not the feed of the town.* The report proposed to ask at the end of the first run. But the site's
  own run fails every night (the town hall refuses it), 90 minutes before the morning job, so every change of address would have taken all events off, and the ones published by hand would have stayed off.
  What remains: a cancellation in the first one or two days after a wrong address is not noticed by the site; the morning job says FAILED on those days. `new_address_days` in the config can set another number.
- m3: the map is never taken for the feed of the town. Round 14 m3 to m7 are still open (each needs a change in `config/sources.yaml`).
- m1, m2, m4: as proposed.
- Gate: 481 unit and 159 browser tests. On a copy of the real events, be35fce and this version side by side: two mornings of the feed and the real map refresh, the same 79 drafts and 78 public items.

## Round 19 (1 January 2027): the fixes for round 18, not deployed
Session session_01Q95RvTMmVibMJAvGSTch8j, `be35fce..0c6b88e`, report `2027-01-01-round19-independent-review.md` (848e82a). 0c6b88e **SAFE TO DEPLOY**, going back to be35fce safe.
0 BLOCKER, 2 MAJOR (both PRE-EXISTING), 3 MINOR (INTRODUCED). **Not cleared**: two MAJORs are open. All reproduced by the coordinator with the reviewer's probes, on 0c6b88e and on be35fce.

| Finding | On the live site today | Outcome |
|---|---|---|
| M1 A moved place published from "Taken off by the source" before the next refresh stays at its old position for good | needs a new copy of the map; all 19 places | **Assel to decide**; proposed: fix |
| M2 The clock for an unread address starts again at every change, so with `docs/LIVE_COMMIT` forgotten a cancelled event stays public without end | needs a new feed address; all 59 events | **Assel to decide**; proposed: fix |
| m1 A good new address takes off an event that the feed had dropped and an editor published, or that was moved to a later day | none of the 59 | **Assel to decide**; proposed: fix with M2 |
| m2 A corrected place name has to be chosen again at every later publication | none of the 19 | **Assel to decide**; proposed: fix with M1 |
| m3 No test for an old review page after the map moved the place | no fault, only a missing test | **Assel to decide**; proposed: add it |

M1 and M2 are each the second finding in the same mechanism, so the rule has to change, not the case (skill, section 3). Proposed rules:
- M1: *the editor's decision on a place is about one position on the map; when the map has it somewhere else, whenever that is noticed, the place goes off and the editor is asked.* As for events.
- M2 and m1: *what counts is the last time the town's feed was read at any address, for the feed as a whole, not a date on each event.*

## Waiting for Assel
- `privacy.contact` in `config/site.yaml`: who families can write to (round 5 m3).
- Round 1 #4: features 18-20 against feature 08 ("no child data").
- Round 1 #6: telling the host when another phone changed an answer needs a new stored field, so not before the freeze ends.
- Round 1 #9: limits belong in `config/site.yaml`, which only Assel changes. Proposed lines under `parties:`, with today's values:
  `max_guests: 60`, `max_questions: 100`, `max_updates: 30`, `max_siblings: 3`, `max_adults: 4`, `note_length: 300`.
  Already read from config when present: `max_notes_per_child: 100` under `parties:`, and a new group `cleanup:` with `seconds_per_run: 7`.

