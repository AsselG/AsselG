**Live version (ef2ea32): SAFE TO KEEP LIVE.** It has no daily job and, as the brief says, no published events. I found no new privacy, allergy-note or party problem.
**ffa7d47 with today's config: NOT CLEARED, fix M1, M2, M4 and M5 first.** The deploy by itself shows families nothing new. The risk starts when an editor publishes an event by hand: a later change or cancellation can then still leave a wrong time or a cancelled event on the site. If it must go out sooner, nobody should publish until these are fixed.
**ffa7d47 with the settings in proposal 22: FIX FIRST.** M1, M2, M3 and M5 before `auto_publish: true`.

# Independent review, round 9 (2026-12-28)

- Subject: `ac2ecaa..ffa7d47`, reviewed at ffa7d471c417b82ecc6df0f3c70825bb45661f88. `ef2ea32..ac2ecaa` was read for interactions.
- Count: **0 BLOCKER, 5 MAJOR** (2 INTRODUCED, 3 PRE-EXISTING), **7 MINOR** (3 INTRODUCED, 4 PRE-EXISTING).
- Labels compare with ac2ecaa. PRE-EXISTING here is still new for families: the live version has no daily job.
- Gate on ffa7d47, run once: typecheck clean, **223 unit tests in 23 files passed, 138 browser tests passed, 0 failed**.
- No request went to production, Netlify's API or Blobs. The town hall's two feeds were each read once and saved; its robots.txt answered with a redirect, which I did not follow (`config/sources.yaml` notes that /download/ is allowed).
- Probes: `probes/round9-probe.mts` (Q1-Q12, a fake town hall) and `probes/round9-web.mjs` (W1-W8, the built site, both configs). Q1-Q9 also ran on ac2ecaa to tell INTRODUCED from PRE-EXISTING.

## What this means
[Certain] The main idea works. 833 random days with 1,666 editor clicks, two feeds, moves, notices and overlapping runs broke none of the rules (Q11): a refused event never came back, and nothing stayed public after its source said something new.
[Certain] What is left sits at the edges of that idea: **what the editor is shown when asked again** (M1), and **changes the job does not see or remember** (M2-M5).
The brief says a family sent to a cancelled event or a wrong time is MAJOR however rare the trigger, so I ranked by that. By likelihood I would fix M1 first, then M3 and M5, then M4 and M2.

## MAJOR

### M1 - When an event changes, the review page tells the editor that the old time is the time now
CONFIRMED. **Both configs.** The false "Now:" line and the outdated question are INTRODUCED. The form filled with the old time came with 38cdb3c.
`app/[lang]/admin/queue/[id]/page.tsx:36`, `:49`, `:70`; `pipeline/run.ts:154`, `:320`.
- Steps: (1) In the evening an editor presses "Save draft" on an 11:00 event and leaves the page open. (2) The town hall moves it to 17:00 and the morning job runs. (3) The editor presses Publish. (4) The page refuses, then the editor presses Publish again. (5) A parent goes at 11:00.
- W1, real pages, what step 3 answers: `You were looking at: 2027-01-05 11:00 ... Now: 2027-01-05 11:00 ... Read the source text again and decide.` The feed says 17:00. The "Starts" field also says 11:00. A smaller line below, and the source text, do say 17:00.
- W1, after step 4: public at **11:00** on the day itself. The job no longer objects, because the new facts now count as decided.
- W2, no old page needed: an event the editor published moves to 17:00. The queue card and the form show 11:00 with the note "Now: 17:00". Publish puts 11:00 back.
- Q3, the reverse: it moves to 17:00, then back to 11:00 before the editor looks. The question still says **"Now: 17:00"**. ac2ecaa corrected that text to 11:00.
- Cause: an edited draft keeps the editor's own values, and the page prints those as "now". The builder's test uses a draft nobody had edited, where the two are the same.
- Fix: take "Now" from what the source last said, not from the draft. When they differ, show both times next to the field and make the editor choose one before publishing. Rewrite or remove the question when the source changes again.

### M2 - An event without a time in the feed stays public when it is taken off on the last evening
CONFIRMED, INTRODUCED. **Both configs.** `pipeline/run.ts:173-175`, `pipeline/feeds.ts:75`.
- Steps: (1) The feed gives a day but no readable time ("Matí"). (2) An editor fills in 11:00 and publishes. (3) The evening before, the town hall takes the event off its agenda. (4) The job runs in the morning. (5) A parent goes.
- Q7: `Contes @2027-01-05T11:00` is still public on the day. "Circ", which had a time in the feed, is gone, as it should be. On ac2ecaa both are gone.
- Cause: "is it over?" now uses the time from the feed. An unknown time counts as midnight, so at 05:23 the event seems over.
- How likely: [Certain] none of the 254 entries in today's agenda lacks a time.
- Fix: when the source gave no time, count the event until the end of its day, or use the later of the source's and the editor's time.

### M3 - A refusal or correction is still forgotten when an event is postponed without a new date
CONFIRMED, PRE-EXISTING; the claim "refusals, corrections and removals survive a move to a later day" does not hold here. `pipeline/run.ts:190-197`. **Only with auto-publish.** With today's config the event returns to the queue without the decision.
- Steps: (1) An editor rejects an event of 5 January, takes it off, or corrects 11:00 to 17:00. (2) The town hall postpones it: "AJORNAT Contes" with the old day still there, or it leaves the agenda for a while. (3) The 5th passes. (4) On the 8th the same number returns with 19 January.
- Q1, all six combinations: on 6 January `no draft`; on 8 January `Contes @2027-01-19T11:00 (auto)`. The rejected event is public. The corrected one is public at the time the editor had called wrong.
- The builder's test covers only a postponement that already has its new day.
- Fix: keep the decision (number and answer are enough) for some months after the day has passed, instead of deleting it the next morning. The length belongs in config.

### M4 - Switching off the only source asks nobody
CONFIRMED, PRE-EXISTING; the claim "events of a switched-off source go to the editor once" is not true with **today's config**, which has exactly one enabled source. `pipeline/run.ts:339` (`active.size`).
- Steps: (1) An editor publishes "Circ". (2) The owner sets that source to `enabled: false`. (3) The town hall cancels Circ. (4) A parent goes.
- Q2, one source: `Circ @2027-01-05T11:00 (editor)` stays public, nothing in the queue. With a second source enabled it does go to the queue. The builder's tests always have a second source.
- Fix: do the check also when no source is left. If the condition guards against a broken sources file, test for a missing or empty file instead.

### M5 - Several ordinary ways to announce a change are not noticed
CONFIRMED in code; [Likely] that the town hall will write one of them. PRE-EXISTING. **Both configs.** `pipeline/feeds.ts:62-64`.
- Steps: (1) An event is public. (2) The town hall writes the change only in the text. (3) The job runs. (4) A parent goes.
- Q8, not noticed: "Avís: l'activitat es trasllada al Teatre Mira-sol", "L'acte no es durà a terme", "No es fa per mal temps", "Nou horari: 17 h", "Nova data: 12 de gener", "Nova ubicació: ...", "ATENCIÓ: l'acte passa a les 17 h".
- "Avís" counts only with a date after it. [Certain] The town hall also writes it without one: today's entry 49409 says "Avís : Data de finalització d'exposició pendent de confirmació".
- If the day, time or place fields change too, the job does notice.
- Fix, a rule instead of more words: once an editor has decided, compare the whole text, not only texts with a known word. For events that publish themselves, let "Avís" count without a date and add these phrases.

## MINOR

### m1 - The warning "its source says cancelled" is lost after one confirmation
CONFIRMED, INTRODUCED. `app/api/admin/draft/route.ts:65`, `pipeline/run.ts:253`. Both configs.
- W4 and Q4: an editor ticks the box and publishes, then takes the event off ("it is cancelled after all"). The review page now has no box and no note, and Publish puts the cancelled event back. On ac2ecaa this was refused.
- MINOR because someone must publish an event that was just taken off, and the source text on the page still shows "CANCEL·LAT".
- Fix: keep who cancelled it, and store the confirmation separately. Taking the event off removes the confirmation.

### m2 - An editor cannot find a cancelled event to confirm it
CONFIRMED, INTRODUCED (the new tick box has no way in). `app/[lang]/admin/queue/page.tsx:15`. W4: 0 links to it in the queue, the rejected list or the published list; only a saved address works. Fix: a "Taken off by the source" list.

### m3 - "Save draft" on a published event does not change what families see
CONFIRMED, PRE-EXISTING. `app/api/admin/draft/route.ts:36`, `:70`. W3: publish, press Back, correct 11:00 to 18:00, press "Save draft". No message appears, the form shows 18:00, families keep seeing **11:00**. MINOR because the button says "draft". Fix: for a published event, hide the button or say that families still see the old version.

### m4 - A second entry that arrives already cancelled takes the first one off
CONFIRMED, PRE-EXISTING. `pipeline/run.ts:246`. Q5: number 1 takes place; number 2 has the same title, time and place and arrives as "CANCEL·LAT". Number 1 leaves the site, and leaves again the day after the editor republishes it. Families miss an event; nobody is sent wrong. Today's feeds have no such pair. Fix: do not match by title when the cancelled entry has its own number and the other number is still listed.

### m5 - Cancelled in two feeds, listed again in only one: hidden for good
CONFIRMED, PRE-EXISTING. `pipeline/run.ts:315`. Q6: feed b drops the event, feed a lists it again; it stays withdrawn because of feed b. The claim says "when all of them list it again", so this follows the rule, but the editor is not told. Fix: ask the editor when a page that cancelled no longer lists the event at all.

### m6 - A changed point on the map is not noticed after an editor's decision
CONFIRMED, PRE-EXISTING. `pipeline/feeds.ts:71`. Q9: the feed moves the point 3.5 km under the same place name; the public pin stays. Fix: include the coordinates in what is compared, with a small tolerance.

### m7 - In the first view, number pins cover each other
CONFIRMED. The larger tap area is INTRODUCED; the overlap was already reported in round 8. `components/MapView.tsx:46`. W7, 320 px, the real agenda: the centre of 6 of 10 number pins lies under something else, so a tap there can open another group. One tap zooms in and shows all 70 single pins, and the list below has everything. Fix: group pins by distance on the screen, not only by exact point.

## What the commit claims
| Claim | Result |
|---|---|
| A decision keeps what each source said; any later difference takes the event off and asks | [Certain] True for day, time, place name and recognised notices (Q11). See M1, M2, M5, m6 |
| An old review page saves and publishes nothing | [Certain] True (W1, W5) |
| ... and shows what it says now | [Certain] **Not true** for a draft an editor had touched: M1 |
| Refusals, corrections, removals survive a move to a later day | [Certain] True when the new day is known at once. Not in M3 |
| Cancelled by several pages, back when all list it again | [Certain] True. See m5 |
| Publish a cancelled event after ticking a box, until the source says something new | [Certain] True (W4). See m1, m2 |
| Two entries with the same title, time and place are two events | [Certain] True. See m4 |
| Events of a switched-off source go to the editor once | [Certain] **Not true** when it is the only source: M4 |
| A day corrected to a later one stays until then | [Certain] True |
| More words for "cancelled" | [Certain] True. See M5 |
| No plan for an event that is over | [Certain] True on the page and the server, also from a form left open overnight (W6) |
| The number pin has a 44 px tap area | [Certain] True, 44 x 44 (W7). See m7 |

## Checklist
| Item | What I ran or read | Result |
|---|---|---|
| 1 Private stays private | Diff; W5 | [Certain] Fine. No party page or route changed. The new `was=` text on the admin page is printed as text; a script in it did not run |
| 2 Ids are public | Diff; W5 | [Certain] Fine. A draft id without the admin key gives 404 |
| 3 No child data, cookies, location | Diff | [Certain] No new family field or cookie. The conflict with features 18-20 still waits for Assel |
| 4 Photos | Not touched | Gate only |
| 5 Host and admin areas | W5 | [Certain] Publish, reject, the job and the review page all answer 404 without the key |
| 6 Party storage | Q12: party, plan, group, profile, reply and secret documents before and after runs | [Certain] Identical |
| 7 live-party.test.ts | `git diff ef2ea32..ffa7d47` | [Certain] Empty; it passes |
| 8 Ordinary use loses nothing | Diff | [Certain] No answer code changed. Round 6 N2-N4 stay open |
| 9 Deletion promises | Diff | [Certain] Cleanup changed only where its key check lives (before this range); same check |
| 10 features and config | `git diff ef2ea32..ffa7d47 -- features config` | [Certain] Empty |
| 11 Steps not weakened | `git diff ef2ea32..ffa7d47 -- tests/steps` | [Certain] Fine. The helper now reads only finished files; one older step reads the new place where items are stored, with the same assertion |
| 12 Failing test first | See below | [Certain] All 22 parts I reverted make a test fail |
| 13 Values from config | Diff | No new limit in code. Zoom 16 and 60 days are now listed in proposal 22 for Assel |
| 14 Test hooks | Diff | [Certain] `lib/test-hooks.ts` unchanged |
| 15 AI output | Diff | [Certain] The hosted job never calls a model |
| 16 Gate | See the top | [Certain] **Met** |
| 17 No lost updates | Q11, W1, reverts | [Certain] Publish and Save write only if the draft is unchanged. Take off and Reject still write without that check (`lib/gathering.ts:140`); Q11 found no harm |
| 18 Phone | W6-W8 at 320 px: "over" page in ca (dark), es, en; home page; review page with the box | [Certain] No sideways scroll, no serious axe problem, texts in three languages |

**The switch from today's store.** Q10 ran the real agenda over 40 drafts in the November shape. Today's config: 0 public, 34 waiting. Proposed settings: 70 public, 3 waiting for a location. Day, time, place and point of every public event match the feed, and a quiet morning never makes an open review page look outdated.

### Fixes I reverted to see their tests fail
- Unit tests, 17 parts. Sixteen one at a time, in separate copies: notice text in the facts; past for every source; not on a day the feed was unread; listed again outside the word filter; every page must take it back; the confirmation; "cancelled" said again; who cancelled a refused event; two numbers; the refused twin; the editor's events of a switched-off source; asked only once; listening after a corrected day; the source's own end; the old letter "ŀ"; items written only if unchanged. The seventeenth, old drafts without facts, was reverted together with the browser parts below.
- Browser tests, five parts in one build: the mark of the version seen; the confirmation box; "over" on the page; "over" on the server; the 44 px area. The five tests for them failed; the other three in those files passed. The page and the server share one test, which stops at the page, so the server half was not proven on its own.
- Not reverted: a second entry just like one an editor took off is held back (`pipeline/run.ts`, `twin.held`). I saw no test that names it.

## Limits of this review
- Only Chromium was used, and map tiles were blocked here, so pins were seen on an empty background.
- The job was not timed on Netlify or run against Blobs; the store's conditional writes were tested on files.
- What the live store holds comes from the brief; I did not check it.
