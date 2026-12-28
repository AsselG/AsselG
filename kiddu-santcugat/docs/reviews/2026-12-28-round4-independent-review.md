# Verdict on deploying d4fc84d: FIX BEFORE DEPLOY
# Verdict on the page now live (0d72b38): FIX BEFORE NEXT SHARE

Independent review, round 4, of `0d72b38..d4fc84d`. The reviewer is a fresh session that never saw the build. Everything ran
locally. Nothing was sent to production, the Netlify API or its Blobs store. No app code, test, feature or config file was changed.

Counts: **BLOCKER 1 · MAJOR 1 · MINOR 7**

- **Why not deploy.** [Certain] The new "your note does not fit" refusal answers questions about a hidden note. Anyone with the
  link can learn that a child has a private note, how long it is, and confirm its exact words by guessing. The version now live does
  not do this. Also, after the deploy, a family that already answered and comes back to change something silently loses the brothers
  and sisters it had added.
- **Why fix before sharing again.** [Certain] On the live version a second parent's note still replaces the first parent's allergy
  note (round 3, M1). d4fc84d does fix that. I found no path on the live version that shows a note or a parent's name to a guest, so
  the page does not need to come down. Until a fixed version is live, the host should copy every note from the host page now.
- **The rest of the range is good.** Both problems are in d4fc84d. The other three code commits have no BLOCKER or MAJOR.

**Gate** on d4fc84d (`npm run gate`, run once, Playwright with `--trace off`): typecheck clean · Vitest **18 files, 128/128 passed** ·
Playwright **115/115 passed** (2.5 min).

**Probes:** `docs/reviews/probes/round4-*`, output in `docs/reviews/probes/results-round4.txt`. Two local production builds ran side by
side, the deployed version and the reviewed one, on **one shared store**. So "answered before the deploy, came back after it" was
played for real.

---

## BLOCKER

### B1. A stranger with the link can confirm what a family's private note says
CONFIRMED · INTRODUCED (d4fc84d)

- **What is wrong.** [Certain] The server refuses an answer when old notes plus the new note pass 1,209 characters, and says so with
  `err=note`. A note that is already stored is not added again, so it never counts. Together, "accepted" or "refused" tells the
  sender about text they are not allowed to see.
- **Where.** `lib/party-logic.ts:214` (a repeated note is skipped), `lib/party-logic.ts:216` (the length check),
  `app/api/party/[id]/answer/route.ts:35` (the visible refusal).
- **Who and how.** Anyone in the WhatsApp group. The ordinary form is enough: no cookie editing, no tools.
  1. Answer for Pau four times, each time with a different 300-letter note. All four accepted: Pau has no note. The fourth
     refused: Pau has one.
  2. For another child, send three such notes, then a fourth, one letter shorter each time until it is accepted. This gives the
     exact length of the hidden note, and leaves no room for more.
  3. Now send guesses: "Celiac", "Gluten free", "Nut allergy". A wrong guess is refused and **writes nothing**. The right one is accepted.
- **Proof.** `round4-http.mjs` section 1. Marta's note was "Nut allergy":
  ```
  four 300-letter notes, child WITHOUT a note: ok ok ok ok
  four 300-letter notes, child WITH a note   : ok ok ok refused
  length found for the hidden note: 11 (real: 11)
   guess "Gluten free": refused = wrong
   guess "Milk allergy": refused = wrong
   guess "Nut allergy": ACCEPTED = this is the note
  ```
  Section 2 sends notes to the deployed version: it gives one identical reply every time, so the leak is new.
- **How bad in practice.** [Certain] The guess must match the whole note, letter for letter, including capitals. [Likely] Short
  notes such as "Celiac" are easy to find, and a long personal sentence is not. The host would see the filler text. But whether a note
  exists, and its length, always leak. It ranks as BLOCKER because of checklist A1 ("however rare the trigger") and the review brief.
- **Side effect of the same limit.** [Certain] Once someone has filled a child's notes, the real family's allergy note is refused, and
  so is the rest of their answer. The page does tell them to contact the host directly.
- **Fix, in words.** What a guest sees must not depend on what is stored. Moving the length check before the duplicate check stops the
  guessing, but existence and length would still leak, so it is not enough. The safer way: never refuse because of earlier notes. Accept
  and keep the new note, and put the brake somewhere that has nothing to do with the text, for example a limit on answers per child
  per hour, kept outside the party keys. If a very high size cap must stay as a last resort, the guest still gets the normal reply and
  the host is the one who is told. Add a test that sends the same series of notes to a child with a note and to one without, and
  expects identical replies.

---

## MAJOR

### M1. A family that comes back to change its answer silently loses its brothers and sisters
CONFIRMED · INTRODUCED (d4fc84d)

- **What is wrong.** [Certain] The form is now filled in only when the cookie proves "this phone answered last". Cookies from the
  deployed version never pass, and a cookie also stops counting once the other parent answers. The form then opens with the child
  already chosen, but with no brother or sister and 0 adults, and no warning. Sending it replaces the whole answer.
- **Where.** `app/[lang]/party/[id]/page.tsx:47` (`own`), used at lines 56, 135 and 156. `lib/party-host.ts:57-59`.
- **Who and how (1).** Every family that answered the live party before the deploy.
  1. Marta answered for Pau: Pizza, sister Ona with Pasta.
  2. The new version is deployed.
  3. She opens the link again on the same phone, changes the food to Pasta and sends. The page says thank you. Ona is gone from the
     list and from the food totals.
- **Who and how (2).** Any two-parent family after the deploy: mum answers with a brother, dad answers with the brother too, mum
  changes the food. The brother is gone.
- **Proof.** `round4-browser.cjs` A, a real phone browser:
  ```
  host, before deploy : Pau answered by Marta Nut allergy Coming Pizza Ona (Pasta)
  child chosen: true | brother in form: "" | warning shown: 0
  host, after change  : Pau Nut allergy Coming Pasta
  ```
  `round4-http.mjs` section 4, case 2: deployed keeps `with Ona (Pasta)`, reviewed ends with `(none)`.
  The adults count drops to 0 the same way (section 3), and so does the parent's name if it is left blank.
- **Why MAJOR.** Checklist 8: ordinary use must never silently erase what a family wrote. The allergy note itself survives.
- **Fix, in words.** Status, food, brothers and sisters are already printed for everyone in the "Who's invited" list, so filling them in
  leaks nothing. Fill them in whenever the cookie names that child, signed or not. Keep the strict check for the adults count and the
  "remove notes" box. When the phone is not the latest, do not send a silent 0 for adults: ask for the number again, or keep the
  stored one if the field was left untouched. Add an acceptance step with a cookie in the deployed format.

---

## MINOR

### m1. A double tap on Send erases the parent's name, and can say a note was not removed when it was
CONFIRMED · INTRODUCED (d4fc84d)
- **Where.** `lib/party-logic.ts:217`, with `lib/party-host.ts:57`.
- **Steps.** A parent who already answered changes the food, leaves the name empty (it is never filled in), and taps Send twice on a
  slow connection. The first request makes the cookie out of date, so the second counts as "another phone".
- **Proof.** Browser C: `Pau answered by Marta Milk` becomes `Pau Milk`, with 2 POSTs seen. HTTP section 5, removing a note twice:
  `note=removed` then `note=kept`, while the host has no note. The page then says "another phone has answered for this child since",
  which is untrue.
- **Fix.** Disable the button after the first tap. On the server, accept the previous signature for a repeat within a few seconds.

### m2. A phone that refuses cookies gets no confirmation at all
CONFIRMED · INTRODUCED (d4fc84d)
- **Where.** `app/[lang]/party/[id]/page.tsx:105` needs `chosen`, which now comes only from the cookie, because
  `answer/route.ts:38` no longer puts the child in the address.
- **Steps.** A parent whose browser blocks cookies answers. The answer is stored, but the page looks as if nothing happened.
- **Proof.** HTTP section 6: `deployed: thanks shown` / `reviewed: NO message`.
- **Fix.** Show a thank-you without the child's name when `ok` is present and no child is known.

### m3. Repeating an earlier note is dropped, so the host may read the wrong last word
CONFIRMED · INTRODUCED (d4fc84d)
- **Where.** `lib/party-logic.ts:214`.
- **Steps.** Mum writes "Nut allergy". Dad writes "No allergies". Mum corrects him with "Nut allergy" again.
- **Proof.** HTTP section 7: the host sees `Nut allergy · No allergies`. Mum's correction is not shown, and she is thanked as usual. The
  allergy text is still there, which is why this is not higher.
- **Fix.** Skip a repeat only when it equals the **last** note. This also narrows B1, but does not fix it.

### m4. The check before sending misses names the server refuses, and the typed note is then lost
CONFIRMED · PRE-EXISTING loss; the new check covers only part of it
- **Where.** `components/AnswerCheck.tsx:22` checks only for empty fields. `cleanName` (`answer/route.ts:18`, `checkAnswer`) also
  refuses dots, digits, brackets and emoji.
- **Steps.** A parent types the child as "Biel P.", or a sister as "Ona (2)", with an allergy note, and sends.
- **Proof.** Browser D: `err=child`, note left in the form `""`. The message is "Please choose your child, or write their name", though
  they did write it. The page does say the answer was not sent and to write the note again, so the loss is not silent.
- **Fix.** Use the same name rule in the browser check, with a message that says which characters are allowed.

### m5. One acceptance assertion was loosened
CONFIRMED · INTRODUCED (d4fc84d)
- **Where.** `tests/steps/party.steps.ts:234-236`. The old step required the host's whole row to be **identical** after blank answers
  from other phones (`toBe(before)`). It now requires only that the allergy text is there and that "Marta" is not.
- **Why it matters.** Checklist 11. The parent's-name rule was changed on purpose (round 3, m1), so an edit was needed, but the check
  on everything else in the row went too.
- **Fix.** Compare the whole row again, with only the parent's name taken out.

### m6. The small-photo fix on the phone has no test
CONFIRMED · INTRODUCED (fc4a6ff)
- **Where.** `components/ImagePicker.tsx:44`. No test mentions ImagePicker or picks a small sideways JPEG through the form. CLAUDE.md
  ATDD 5 asks for one. The behaviour itself is right: I picked a 7 KB photo stored 320x200 with a "turn me" mark. The deployed version
  sends it as 320x200, the reviewed one as an upright 200x320.
- **Fix.** Add a browser step that picks `sideways-restarts.jpg` and checks the size of the file the form will send.

### m7. New limits are written in code, not in config
CONFIRMED · INTRODUCED (d4fc84d, c689a19)
- **Where.** `lib/party-logic.ts:201` (four full notes per child), `lib/cleanup.ts:15` (7 seconds per run). Checklist 13. The older
  hard-coded limits already wait for Assel, and the builder may not edit config, so these belong on the same list.
- **Fix.** Add them to the proposed `config/site.yaml` lines. If B1 is fixed as described, the note limit disappears.

---

## Does each fix have a test that fails without it? (checklist 12)
Each fix was reverted in its own scratch copy, then the test was run. I ran all of these:

| Fix | What I reverted | Result |
|---|---|---|
| 4e6db69 / fc4a6ff picture cleaner | `lib/image-clean.ts` from 0d72b38 | `image.test.ts`: **8 of 17 fail** ✔ |
| c689a19 cleanup resumes | `lib/cleanup.ts` from 0d72b38 | `cleanup.test.ts`: **1 of 4 fails** ✔ |
| c689a19 admin login | `lib/admin.ts` from 0d72b38 | `admin.test.ts`: **fails** ✔ |
| c689a19 test hooks | raw environment checks in `server-context.ts` and `pipeline/run.ts` | `test-hooks.test.ts`: **1 of 7 fails** ✔ |
| d4fc84d notes are added | a new note replaces the old one | `answer-route.test.ts`: **2 of 9 fail** ✔ |
| d4fc84d own secret | secret taken from the admin key | `answer-route.test.ts`: **1 of 9 fails** ✔ |
| d4fc84d cookie stops counting | `answeredMs` left out of the signature | `party-guest` + `answer-route`: **2 of 14 fail** ✔ |
| d4fc84d conditional writes (Blobs) | write without a condition | `same-moment.test.ts`: **1 of 6 fails** ✔ |
| d4fc84d host edits | plain read, then write | `same-moment.test.ts`: **1 of 6 fails** ✔ |
| d4fc84d form checked before sending | the check never stops the form | Playwright "Food must be chosen…": **fails** ✔ |
| fc4a6ff phone straightens small JPEGs | not run, there is no test | **gap**, see m6 |

I did not separately revert the daily limit's conditional write or the smoke script's picture check. Both have tests, which pass in the gate.

## Checklist: checked and found fine
- **A1 Private stays private: fails through B1 only.** [Certain for the paths tried] The note, the parent's name and the remove box never
  appeared to a guest with: no cookie, a plain id, a signature copied to another child, another party's signature, `?g=`, repeated
  parameters, or `err`/`note`/`ok` in the address (HTTP section 8). The calendar file has neither. Typing " PAU " as a new child shows
  nothing and keeps the note. A clear request with only a plain id is refused. The one `console.log` in app, lib and netlify prints the
  cleanup counts. The live version passed the same kind of checks (section 9).
- **A2 Ids are public.** [Certain] A guest id alone proves nothing. The signature covers party, child and time of the last answer, and
  uses a random 32-byte secret made by the site, not the admin key.
- **A3 No new child data.** [Certain] The range adds no form field. The open conflict about features 18–20 is still Assel's.
- **A4 Photos.** [Certain for the files tested] I made 19 pictures: JPEG in all 8 rotations, progressive, CMYK and grey; PNG plain,
  palette, transparent and animated; WebP lossy, lossless, transparent and animated. After cleaning all 19 show the same pixels, the same way up, and the camera name is gone. All are synthetic, so real phone photos are [Likely], not [Certain].
- **A5 Host and admin areas.** [Certain] The host page, a wrong host link, both admin pages, a host action and the cleanup call all return
  404 without a key. A wrong or accented admin key is refused without a crash.
- **B6 Party storage.** [Certain, by reading] No new or renamed `party:*`, `partyans:*`, `partyq:*`, `partyimg:*` keys or fields, and an
  empty note or name is stored as absent, as before. The new keys `secret:guest` and `cleanup:next` are outside those groups. A note can
  now be longer than 300 characters, in the same field.
- **B7 `live-party.test.ts`.** [Certain] The diff is empty, and it passes.
- **B8 Ordinary use: fails through M1 only.** [Certain] Two parents' notes are both kept, a blank answer keeps the note, and a page opened
  on the deployed version and sent to the new one stores its answer and note (browser B). Known and not worse: a stranger can still
  overwrite an answer, and can remove notes by answering twice. On the live version one request is enough.
- **B9 Deletion.** [Certain locally] A stopped cleanup goes on from where it was, and pictures left without a party are deleted. If a run
  does not finish within one night, expired parties earlier in the list wait one more day, but nobody can open them meanwhile.
- **C10 Features and config.** [Certain] The diff is empty, and so is the one for `tests/milestone.ts`.
- **C11 Steps.** One assertion loosened (m5). The other step changes add checks.
- **C13 Config values.** See m7. **C14 Test hooks.** [Certain by reading and test] Off on Netlify and with the remote store.
- **C15 AI output.** Not touched, except that the pipeline clock is now exported for a test.
- **C16 Gate.** Passes, numbers above.
- **D17 Lost updates.** [Certain locally, Likely on Netlify] Answers, host edits and the daily limit are computed again when someone else
  wrote in between. After 8 refusals it writes anyway, by design. Whether the hosted store behaves the same cannot be checked under this
  review's rules. After a deploy the owner can open `/api/health`: `sameMoment` must be `true`.
- **E18 Phone.** [Certain] The gate's 320px Catalan, tap-size and accessibility tests pass. I also opened the host page with four
  300-letter notes, and the new messages, at 320px in Catalan: no sideways scroll. Every new text exists in ca, es and en.

## After the fix
[Likely] B1 and M1 are both small and local to `mergeAnswer`, the answer route and the party page. The next round should replay
`round4-http.mjs` sections 1, 3, 4 and 5 against the new commit, with 0d72b38 as the deployed side.
