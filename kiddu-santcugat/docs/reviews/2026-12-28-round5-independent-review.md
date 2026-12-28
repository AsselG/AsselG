**Live version (0d72b38): FIX BEFORE NEXT SHARE.** A second parent's note replaces the first one there, so an allergy note can disappear (reproduced locally on 0d72b38; already known from round 3, M1).

**586cc01: not safe to deploy yet. Fix M1 first; fix M2 with it (same field).** Everything else can wait. 586cc01 does fix the live note loss, so a long delay has a cost too.

# Independent review, round 5 (2026-12-28)

- Subject: `d4fc84d..586cc01` (c0a57ba, 586cc01). Read for interactions: `0d72b38..d4fc84d`.
- Findings: **0 BLOCKER, 2 MAJOR, 3 MINOR**.
- All testing was local. No request went to production, Netlify or Blobs.
- Gate on 586cc01, run once, Playwright with `--trace off`: typecheck passed, **137 unit tests passed (18 files), 128 browser tests passed**, 0 failed.
- Probes are in `docs/reviews/probes-2026-12-28-round5/`. They refuse any address that is not local.

## MAJOR

### M1. Anyone with the link can read how many adults a family is bringing
**CONFIRMED, INTRODUCED by 586cc01** [Certain]

- **What is wrong:** the code's own rule says nothing the sender gets back may depend on the number of adults (`lib/party-logic.ts:228`). An empty adults field now keeps the stored number (`lib/party-logic.ts:242`). The sender then becomes "the phone that answered last", and the page shows that phone the stored number (`app/[lang]/party/[id]/page.tsx:165`).
- **Who and how:** anyone with the invitation link.
  1. Open `/en/party/<id>?g=<child id>`. The id is printed in the page. The form comes filled with the public answer and an empty adults field.
  2. Tap Send without typing anything.
  3. The adults field now shows the family's number.
- **Also without bad intent:** a grandparent who re-sends the answer sees it too. The tap also removes the parent's name from the host's list (m1).
- **Probe:** `family-answers.mjs`, B:
  ```
  before answering: adults field = ""
  after one tap   : adults field = "2"
  note / name in the page: false false
  ```
- **Live version:** this path does not exist there, because an empty number is stored as 0 [Likely: read in 0d72b38, not run to the end].
- **Why MAJOR and not BLOCKER:** the checklist's list of private items does not name the adults count, and only a number from 0 to 4 leaks. The brief makes any private family data BLOCKER-level, and the code calls this number private. If Assel does too, this is a BLOCKER. The advice is the same either way.
- **Fix, in words:** never show the stored number on the public page, not even to the phone that answered last. Start the field empty for everyone, always with the same help text ("leave empty to keep the number already sent"). For a first answer, empty means 0. Test what the stranger's screen shows after sending.

### M2. A second parent on their own phone still erases the number of adults
**CONFIRMED, PRE-EXISTING (same on live), but 586cc01 claims it is fixed** [Certain]

- **What is wrong:** "a form only erases what it showed" does not hold on a first visit. No child is chosen yet, so the field starts at `0` with no help text (`app/[lang]/party/[id]/page.tsx:165`). The phone sends `0`, and the server reads it as "the family said 0" (`app/api/party/[id]/answer/route.ts:28`).
- **Who and how:** two parents, no tampering.
  1. Mum answers for Pau with 2 adults.
  2. Dad opens the link on his phone, picks Pau, chooses the food and taps Send. He does not touch "Adults staying".
  3. The host now sees 0 adults. Nobody is told.
- **Probe:** `family-answers.mjs`, A:
  ```
  host before : Pau | answered by Marta | Nut allergy | Coming Pizza 2
  dad sees    : adults field = "0" | "keep the number" help shown: 0
  host after  : Pau | Nut allergy | Coming Pasta 0
  ```
- **Why the tests miss it:** `tests/unit/answer-route.test.ts` sends `adults: ''`, which the real first-visit form never sends. The browser test starts from a phone that already has a cookie.
- **Rule broken:** checklist 8, ordinary use never silently erases what a family wrote.
- **Fix, in words:** the M1 fix covers it, because the field is then empty on a first visit too. Add a browser test with two fresh phones.

## MINOR

### m1. A family that comes back after the deploy loses the parent's name on the host's list
**CONFIRMED, INTRODUCED in the undeployed range** [Certain]

- **What is wrong:** cookies from the live version are not accepted any more, so the same phone counts as another one. An empty name field then drops the stored name (`lib/party-logic.ts:246`). Dropping it for a different phone was a decision after round 3; here it is the same phone. The form does not say that leaving the name empty removes it.
- **Who and how:** any family that answered on the live version, comes back on the same phone after the deploy, changes the food and leaves "Your name" empty.
- **Probe:** `live-then-deploy.mjs`, with real 0d72b38 and 586cc01 servers on one store:
  ```
  same phone, new food, still live  : Pau | answered by Marta | Nut allergy | Coming Pasta 2
  same phone, new food, new version : Pau | Nut allergy | Coming Pizza 2
  ```
  The allergy note, food and adults survive.
- **A test hides it:** `tests/ux/answer.spec.ts:33` is called "...changes the food and loses nothing", but line 48 does not check the name, which is lost.
- **Fix, in words:** say next to the name field that an empty name removes the earlier one, or keep the name when the phone holds an earlier cookie for that child (only the host sees it). Correct the test's title or its check.

### m2. Switching the form to another child carries the first child's answer over
**CONFIRMED, PRE-EXISTING (same on live)** [Certain]

- **What is wrong:** the form stays filled with the first child's food, brothers, sisters and adults when the parent picks another child (`app/[lang]/party/[id]/page.tsx:125-165`). The server ignores the "seen" brothers and sisters in that case, but not the typed ones, the food or the adults.
- **Who and how:** a parent with two invited children answers for Pau, then picks Jan in the same form and taps Send.
- **Probe:** `family-answers.mjs`, D. Jan was `Pasta 1` from another phone and became `Pizza 2`. The second child also adds the same adults again to the host's total.
- **Fix, in words:** when the chosen child changes, empty the fields or load that child's public answer.

### m3. The privacy page leaves three things out
**CONFIRMED by reading, INTRODUCED by c0a57ba** [Certain]

- **Adults:** `lib/privacy-text.ts`, "Birthday invitations". The page says adults are kept but not who sees the number. After the M1 fix, add it to the things only the host sees, in all three languages.
- **Classes:** a class's name and invitation link are stored (`lib/social.ts:91-92`) and nothing ever deletes them, even when the last family leaves. The page gives an end for the family profile but does not mention this.
- **Contact:** `privacy.contact` is not in `config/site.yaml`, so families are told to ask "the parent who shared Kiddu with you". That parent cannot see or delete anyone else's data. Assel should set an address before the deploy.

## Privacy page, sentence by sentence
The ca, es and en texts say the same thing. Days come from config (14 and 7) and cookie days from `lib/http.ts` (180).

| Sentence | Result |
|---|---|
| Map: nothing kept; "Near me" stays on the phone | True. Probe: no cookies, no browser storage, no new requests after "Near me", coordinates never sent |
| Party: what is kept | True. The list is short: host's name, message, menu and updates are also kept, all typed by the host |
| Location and camera data are removed from pictures | True: read `lib/image-clean.ts`, its unit tests pass |
| Anyone with the link sees the invitation, first names, who is coming, food | True |
| Notes and parent's name only for the host | True on every public surface tried (item 1 below). The person who runs Kiddu can too, as the page says further down |
| A question is public once answered | True: read `publicQuestions` |
| Party deleted after 14 days, or earlier by the host | True: removed by the first daily run once more than 14 days have passed |
| Plans: what, who, 7 days | True: read `canViewPlan`, `purgePlanIfExpired` |
| Family profile: what is kept, never children's names | True: read `Profile` |
| Class sees name and ages; connected families also interests and languages; casal weeks private unless shared | True: read the class, family and casal pages |
| "Delete my family"; birthday events are separate | True: read `deleteFamily`. For classes see m3 |
| The person who runs Kiddu can open notes | True |
| Netlify stores this in the United States | **Not checked.** No region is set in the code, which fits [Likely]. `CLAUDE.md` says "Netlify (EU)", so one of the two is wrong. Assel should check it in Netlify |
| OpenStreetMap receives the IP address when a map opens | True. The home page opens a map by itself |
| WhatsApp and Google Maps open only when tapped | True |
| No advertising; AI never gets family information | True: the only AI code is the pipeline for public listings |
| Cookies: only family, plans and events, up to 180 days | True for families. The editor also has a 12-hour sign-in cookie |
| Contact and rights | See m3 |

## Home page claims
- True, read and tried: no account or app for invitations; families answer, choose food and ask in one place; plans by link; casal weeks shown only when shared; answers deleted after 14 days; no tracking cookies; location stays on the phone.
- "1 allergy note, not shown to guests": true.
- The introduction sets no cookie and sends no request of its own.

## Claims of 586cc01
| Claim | Result |
|---|---|
| Replies never depend on private notes | True for notes. Not true for the number of adults (M1) |
| A form only erases what it showed | False for adults on a first visit (M2) and for the parent's name (m1). True for brothers and sisters |
| One tap on Send goes through | True |
| A thank-you also without cookies | True |
| Names checked in the browser with the server's rule | True: both use `cleanName` |
| New limits read from config when present | True, with fallbacks of 100 notes and 7 seconds in the code |
| No change to what is stored for a party | True (item 6) |

## Fixes reverted to see their tests fail
- **Server side:** `lib/party-logic.ts`, `lib/party.ts` and the answer route put back to d4fc84d. In `answer-route.test.ts`, **9 of 18 tests failed**: the reply that depended on a note, 120 notes, a repeated note, four on brothers, sisters and adults, names with odd signs, and the double tap.
- **Browser side:** five single changes undone (double-tap guard, name check, thank-you without cookies, form showing the public answer, redrawing small JPEGs). In `answer.spec.ts`, **5 of 5 tests failed**, one per change.

## Checklist items checked
1. **Private stays private:** fine for notes, parent's name and keys. `private-stays-private.mjs` tried 6 cookies (none, plain id, made-up signature, another party's, another child's, the family's own) on 8 addresses, plus the new-child path with `pau`, `PAU `, ` Pau` and `Páu`, blank and not blank: **0 leaks**. The adults count is M1.
2. **Ids are public:** fine. A copied id gives no more than the public list.
3. **No child data, tracking or stored location:** no new field in this range. The open conflict about features 18-20 is still Assel's.
4. **Photos:** not changed in this range; read, and tests pass.
5. **Host and admin areas:** 404 without the key in the same probe. The host key is stored only as a hash.
6. **Party storage unchanged:** fine. Keys and fields written by both versions into one store were compared: no new `party*` key or field. `secret:guest` is new but holds no party data.
7. **`live-party.test.ts`:** no difference in either range.
8. **Ordinary use loses nothing:** notes, brothers and sisters survive. Adults do not (M2); the parent's name, see m1.
9. **Deletion promises:** read `lib/cleanup.ts`; tests pass.
10. **`features/` and `config/`:** no difference in either range.
11. **Steps not weakened:** fine. The host row is compared in full again, except the line with the name, which changed on purpose.
12. **Fixes have failing-first tests:** yes, see above. The M2 case has none.
13. **Values from config:** the older fixed limits still wait for Assel (see `ROUNDS.md`).
14. **Test hooks:** not changed in this range; read, tests pass.
15. **AI output rules:** not touched.
16. **Gate:** passes, numbers above.
17. **No lost updates:** answers are written with a conditional update; the same-moment tests pass.
18. **Phone:** home and privacy pages are 320px wide on a 320px phone in ca, es and en. The gate's checks for tap targets and accessibility pass.

## Not checked
- Anything on production, including where Netlify stores the data.
- Real iPhones: only Chromium was used.
