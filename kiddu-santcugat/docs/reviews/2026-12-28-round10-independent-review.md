**Live version (ef2ea32): SAFE TO KEEP LIVE.** It has no daily job and, as the brief says, no published events. I found no new privacy, allergy-note or party problem.
**17435cc with today's config: NOT CLEARED, fix M1, M3 and M4 first.** The deploy by itself shows families nothing new. The risk starts when an editor publishes an event by hand. If it must go out sooner, nobody should publish an event until these are fixed.
**17435cc with the settings in proposal 22: FIX FIRST.** M1, M2, M3 and M4.

# Independent review, round 10 (2026-12-28)

- Subject: `ffa7d47..17435cc`, reviewed at 17435cc84af68ac7d9f01415563aeab9de074a7f. `ef2ea32..ffa7d47` was read for interactions.
- Count: **0 BLOCKER, 4 MAJOR** (1 INTRODUCED, 3 PRE-EXISTING), **8 MINOR** (6 INTRODUCED, 2 PRE-EXISTING).
- Labels compare with ffa7d47. PRE-EXISTING here can still be new for families: the live version has no daily job.
- Gate on 17435cc, run once: typecheck clean, **260 unit tests in 23 files passed, 140 browser tests passed, 0 failed**.
- No request went to production, Netlify's API or Blobs.
- Probes: `probes/round10-probe.mts` (P1-P10, a fake town hall; P1-P9 also ran on ffa7d47 for the labels) and `probes/round10-web.mjs` (B1-B6, the built site, both configs). Round 9's Q1-Q12 ran again on 17435cc, with one line adapted because a confirmation is now stored apart.

## What this means
[Certain] The three rules work, and all five MAJORs of round 9 are closed for the steps it described. 1,029 random days with 2,058 editor clicks broke none of the rules (Q11).
[Certain] What is left is in two places: **what the review form shows and saves** (M1, M3, M4), and **a feed with a word filter** (M2).
The brief makes a wrong day, time or place MAJOR however rare the trigger, so I ranked by that. By likelihood, M1 comes first: 35 of the 254 entries in today's agenda sit exactly on a known place. M2 needs an editor who republishes an event the feed seemed to drop. M3 has no example in today's agenda. M4 needs two changes and a page left open.

## MAJOR

### M1 - The editor types the new place, and the site publishes the old one
CONFIRMED, PRE-EXISTING (also in ef2ea32). **Both configs.** `app/api/admin/draft/route.ts:60-61`; the list is preselected at `app/[lang]/admin/queue/[id]/page.tsx:83`.
- Steps: (1) An editor publishes an event at Plaça d'Octavià. (2) The town hall writes only in the text: "Avís: l'activitat es trasllada al Teatre Mira-sol". (3) The job takes it off and asks. (4) The editor types the new place name, address, latitude and longitude, and presses Publish. (5) A parent goes to the old square.
- B1, real pages: the editor typed "Teatre Mira-sol", 41.47, 2.06. The answer was the queue, without any message. Public: `"place":"Plaça d'Octavià","at":[41.47342,2.08434]`.
- Cause: the "Known place" list still says the old square, and it silently wins over the four fields below it. The page says "The draft, as in the fields below", which is not true here.
- The new rule sends exactly these changes to this form, so it will be used more.
- Fix: use the known place only when the editor changed that list. If both the list and the fields changed, save nothing and ask.

### M2 - An event published from "Taken off by the source" no longer follows its feed when the feed has a word filter
CONFIRMED, INTRODUCED. **Only with the proposed settings** (`titles_with`). `pipeline/run.ts:177` and `:281`.
- Steps: (1) An editor publishes "Taller infantil". (2) The town hall renames it "Taller de nadal", without a filter word. (3) The job treats it as gone. It is not in the queue but under "Taken off by the source", and the page says the source "no longer lists it", which is not true. (4) The editor checks with the organiser, ticks the box and publishes. (5) The town hall moves it to 4 January, 17:00, Teatre Nou. (6) A parent goes on the 5th.
- P2, public after the move: `Taller infantil @2027-01-05T11:00, Plaça Barcelona (editor)`. A later "CANCEL·LAT" is noticed.
- P2, second way in: the event leaves the children's feed but stays in the whole agenda, where the filter hides it. Same result.
- On ffa7d47 the republished event was taken off again the next morning, so no wrong time stayed public.
- This also breaks rule 2: a changed title should ask the editor. Here nothing waits in the queue (`waiting: 0`).
- Fix: the filter should only decide which **new** events come in. An event the job already knows by its number is always read, whatever its title says now.

### M3 - Without a time in the feed, a changed last day is not shown, and Publish keeps the old one
CONFIRMED, PRE-EXISTING; the claim "shows the source's version next to the draft, and where they differ refuses to publish" is not true here. **Both configs.** `lib/gathering.ts:139`; the source text without the last day: `pipeline/run.ts:258`.
- Steps: (1) The feed says 2 to 8 January and no readable time ("Matins"). (2) An editor publishes. (3) The town hall changes the last day to the 5th. (4) The job asks: "compare both versions". (5) The editor sees no difference and presses Publish. (6) A parent goes on the 7th.
- B2, real pages: 0 differences shown, the "Ends" field says the 8th, and the source text says only `02/01/2027 Matins`. Public on the 7th: `2027-01-02 to 2027-01-08`.
- With a time in the feed, the difference is shown (P1b).
- How likely: [Certain] none of the 254 entries in today's agenda lacks a time; 9 last several days.
- Fix: without a time, compare the first **and** the last day. Also print the last day in the source text.

### M4 - A page left open can still publish over a change it never showed
CONFIRMED, PRE-EXISTING; the claim "an old page saves nothing" does not hold here. **Both configs.** `lib/gathering.ts:127-130` (`seenOf`).
- Steps: (1) An event of 2 to 8 January is changed to end on the 9th; the editor opens the page. (2) The next morning the feed says the 3rd. (3) The editor, still on the old page, chooses "The draft" and presses Publish. (4) A parent goes on the 6th.
- B3: no message. Public until the **8th**; the feed says the 3rd. The next runs stay quiet, because the new version now counts as decided.
- Cause: the page's mark contains the source text, which has no last day and no point on the map. A second change in only those two is invisible to it.
- Fix: put each source's fingerprint (`facts`) in the mark.

## MINOR

### m1 - When only the point on the map moved, both choices read the same
CONFIRMED, INTRODUCED. `lib/gathering.ts:140`. P3, moved 3.5 km: "The source now: Plaça Barcelona" / "The draft: Plaça Barcelona". The editor cannot see what differs. Two sources with the same name but different points are also shown as one. Fix: add the distance ("3.5 km from the draft") and a map link.

### m2 - When only the text changed, nothing says so
CONFIRMED, INTRODUCED. P4: "Nou horari: 17 h" appears in the text. The question says "compare both versions", but no difference is listed and the old text is not kept. The editor must notice it in the source text, and Publish keeps 11:00. The warning "the text mentions a change" exists but is not shown for events an editor decided on. Fix: say "only the text changed", show that warning too, and mark the new part or keep the old text.

### m3 - The note says "and back again" when the source did not go back
CONFIRMED, INTRODUCED. `pipeline/run.ts:342`. P5: moved to 17:00, the editor saves the draft at 11:00, the feed still says 17:00. The next morning: "changed at the source after you decided, and back again". The choice below it is right, so Publish still asks. Fix: write that only when the source and the draft agree again.

### m4 - "Not published" while families still see the event
CONFIRMED, INTRODUCED for a confirmed event; the missing-location path is older. `app/api/admin/draft/route.ts:70-71`. B4: a confirmed event is public at 11:00; the editor corrects it to 18:00 and forgets the box. The page says "Not published" and, below, "Families see this event now". The draft is stored with 18:00 while families keep 11:00, although a published event should change only with Publish. Fix: for a published event store nothing, and say "Families still see the old version".

### m5 - Events of a source deleted from the file stay in the queue for good
CONFIRMED, PRE-EXISTING. `pipeline/run.ts:208`. P7: an event of 5 January is still "pending" on 1 June. With `enabled: false` it is forgotten. Fix: also clean up drafts whose source is no longer in the file.

### m6 - A cancellation written as a second entry is ignored
CONFIRMED as behaviour; INTRODUCED for events an editor published. `pipeline/run.ts:267`. P8: the town hall adds "CANCEL·LAT Contes" with a new number, same day, time and place, and forgets to remove the first entry. "Contes" stays public. This is what the commit intends and what round 9 suggested, but it can send a family to a cancelled event. [Guessing] on how often the town hall does this; today's feeds have no such pair. Fix: ask the editor instead of ignoring it. **Assel's decision.**

### m7 - Highlighted source text is hard to read in dark mode
CONFIRMED, PRE-EXISTING. Editor page only: black on dark brown, contrast 2.41 (4.5 is needed). The gate's phone tests do not open the review page. Fix: a light text colour for the highlight in dark mode.

### m8 - Five parts have no test that fails without them
CONFIRMED, INTRODUCED. With each part removed, the unit or browser tests I ran for it stayed green:
- "Avís" or "Atenció" as a heading (`pipeline/feeds.ts:109`);
- the "and back again" note (`pipeline/run.ts:342`);
- taking events that are over out of the queue (`pipeline/run.ts:212`);
- a confirmed event whose cancelled entry changes (`pipeline/run.ts:275`). The behaviour is right (P10);
- the server refusing "Save" on a published event (`app/api/admin/draft/route.ts:39`). The test only checks that the button is hidden.

## What the commit claims
| Claim | Result |
|---|---|
| Any change after a decision takes the event off and asks | [Certain] True for title, day, time, place, point and text in an unfiltered feed (Q8, Q9, P1-P4). Not with a filter: M2 |
| Both versions are shown; no publish or save until one is chosen | [Certain] True for a time, a place name and a last day with a time. Not in M3. See m1, m2 |
| Decisions are remembered for 180 days and stay out of the queue | [Certain] True (Q1, all six cases). See m5 for deleted sources |
| Without a time, an event counts until the end of its day | [Certain] True (Q7) |
| A switched-off or deleted source asks once, also the only one | [Certain] True (Q2 and the revert) |
| A confirmation is stored apart and lost when taken off | [Certain] True (Q4). See m4 |
| Cancelled events have their own list; published from there, they stay until the source says something new | [Certain] The list is there. The second half is **not true** with a filter: M2 |
| A published event is changed only with Publish | [Certain] What families see: true. What is stored: m4 |
| A second entry that arrives cancelled leaves the first alone | [Certain] True (Q5). See m6 |
| Cancelled in one page, dropped there, listed in another: asks | [Certain] True (Q6) |
| A number pin takes in the pins it would cover | [Certain] True. On the real agenda at 320 px, 0 of 3 number pins in view are covered; two taps reach all 70 single pins (B6) |
| Undecided events follow the town hall, except when the text announces a change | [Certain] True (Q10, Q11) |

## Checklist
| Item | What I ran or read | Result |
|---|---|---|
| 1 Private stays private | Diff; B5 | [Certain] Fine. No party page or route changed. A script in `was=` did not run |
| 2 Ids are public | B5 | [Certain] Fine. A draft id without the key gives 404 |
| 3 No child data, cookies, location | Diff | [Certain] No new family field or cookie. The conflict with features 18-20 still waits for Assel |
| 4 Photos | Not touched | Gate only |
| 5 Host and admin areas | B5 | [Certain] Review page, the new list, publish, save, reject and the job all answer 404 without the key. Host pages not touched |
| 6 Party storage | P9, Q12: party, plan, group, profile, reply and secret documents before and after runs | [Certain] Identical |
| 7 live-party.test.ts | `git diff ef2ea32..17435cc` | [Certain] Empty; it passes |
| 8 Ordinary use loses nothing | Diff | [Certain] No answer code changed |
| 9 Deletion promises | Diff | [Certain] The range does not touch the cleanup |
| 10 features and config | `git diff ef2ea32..17435cc -- features config` | [Certain] Empty |
| 11 Steps not weakened | `git diff ef2ea32..17435cc -- tests/steps` | [Certain] Fine. Empty for this range; the two older lines keep their assertion |
| 12 Failing test first | See below | [Certain] 18 of 23 reverted parts make a test fail. The rest: m8 |
| 13 Values from config | Diff | [Certain] 180 days can be set in config, with a default in code that proposal 22 lists. 150 metres for "same place" and about 100 metres for "changed" are fixed in code and not listed there |
| 14 Test hooks | Diff | [Certain] `lib/test-hooks.ts` unchanged |
| 15 AI output | Diff | [Certain] The hosted job never calls a model |
| 16 Gate | See the top | [Certain] **Met** |
| 17 No lost updates | Q11; diff | [Certain] Publish and Save write only if the draft is unchanged. Take off and Reject still write without that check; Q11 found no harm |
| 18 Phone | B5, B6 at 320 px: review page, new list, home page in ca (dark) and es | [Certain] No sideways scroll, choices 62 px or taller, no script errors. Serious axe problem only in m7. The admin texts are in English only, as before |

**The switch from today's store.** Q10 ran the real agenda over 40 drafts in the November shape. Today's config: 0 public, 34 waiting. Proposed settings: 70 public, 3 waiting for a location. Day, time, place and point of every public event match the feed.

### Fixes I reverted to see their tests fail
- Unit tests, 19 parts, one at a time in separate copies. I ran the four test files about the job and the pins. Fifteen fail as they should: text, last day and point in the fingerprint; the notice phrases; no time until the end of the day; keeping what the source says; the known place in another spelling; remembering decisions; the only source switched off; losing the confirmation; the second cancelled entry; cancelled in one page and listed in another; published although gone; a twin of an event taken off; number pins. Four stay green (m8).
- Browser tests (`tests/ux/editor.spec.ts`), four parts in two builds. The server's "choose one", the choices on the page and the list of cancelled events each fail their test. The server's refusal to save a published event stays green (m8).
- Not reverted: hiding "Save draft" on a published event.

## Limits of this review
- The town hall's `www` address now redirects to `santcugat.cat`. I followed the redirect, as the job does, and read each feed once in full after a few short requests that returned only the redirect.
- [Likely, from reading; not probed] If someone changes the address in `config/sources.yaml` from `www.santcugat.cat` to `santcugat.cat`, the stored event numbers stop matching, because they include the host name (`pipeline/run.ts:252`). Decisions would then be found only by title, time and place. Keep the address as it is, or leave the host's `www.` out of the number.
- Only Chromium was used, and map tiles were blocked here, so pins were seen on an empty background.
- The job was not timed on Netlify or run against Blobs. What the live store holds comes from the brief.
- Round 9's browser probe was not run again; B1-B6 and the gate cover the pages this range changed.
