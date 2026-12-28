# Verdict: FIX BEFORE REMINDING FAMILIES

Independent review of `0a2643f..0d72b38` (404979c, 8d32158, 9735895, d2e94aa, 0d72b38) on branch
`claude/mobile-app-kids-activities-be9j8l`. Reviewer: a fresh session that never saw the build. Everything
ran locally (own build, file store in a temp folder). Nothing was sent to production, its Netlify API or its Blobs store.

**Bottom line.** [Certain, within the 31 paths probed] The note and parent-name leak is closed: no path I tried shows another
family's note or parent name to someone who only has the link. What is still broken is **losing** allergy notes through
ordinary use. A second parent who answers from their own phone and writes any note silently replaces the first parent's
allergy note. A reminder to families is exactly what makes second parents answer again, so this should be fixed (or
worked around, see M1) before the reminder goes out. Taking the page down is not needed.

Counts: **BLOCKER 0 · MAJOR 1 · MINOR 7**

Gate on 0d72b38 (`npm run gate`, Playwright with `--trace off`): typecheck clean · Vitest **14 files, 101/101 passed** ·
Playwright **115/115 passed** (2.4 min). Exit 0.

Probes (re-runnable): `docs/reviews/probes/`. Their output from this run is in `docs/reviews/probes/results-2026-12-28.txt`.

---

## MAJOR

### M1. A second parent's note silently replaces the first parent's allergy note (ordinary use, no tampering)
- **What.** [Certain] Mum answers for Nil from her phone with "Severe peanut allergy, EpiPen in bag". Later Dad answers for Nil
  from his own phone and writes "I will pick him up at 19:30". The host now sees only Dad's note. The allergy is gone, and
  nobody is told. Dad's phone has no signed cookie for Nil, so it never shows the "If you sent a note before, the host still
  has it" text (`page.tsx:159` is gated on `own`). Nothing warns him that typing a note deletes the one already there.
- **Where.** `lib/party-logic.ts:202-205` (`noteToStore`: a non-blank note always replaces), called from `lib/party-logic.ts:218`
  and `app/api/party/[id]/answer/route.ts:33`. The help text is at `app/[lang]/party/[id]/page.tsx:159`.
- **Is it new?** [Certain] No, it was already like this before d2e94aa. d2e94aa fixed the blank-answer case only. It is in
  scope because question 2 asks about it and the stake is a child's allergy.
- **Reproduction.** `node docs/reviews/probes/privacy-probe.mjs`, Q2 section:
  `FAIL second parent from another phone with a different note keeps the allergy note (… Nil answered by Jordi I will pick him up at 19:30 …)`
- **Status.** CONFIRMED.
- **Fix (in words, storage unchanged).** In the answer route, decide "is this the family's own phone?" with
  `guestFromCookie(p.id, cookie) === target.id`. If it is not, and both a stored note and a new note exist, store
  `old + " · " + new`, cut to 300 characters, instead of the new one. Only the owner phone (or the host) may replace or clear a
  note: ignore `clearNote` unless the cookie is valid for that child. This also stops a stranger from ticking "Remove my
  note" by hand-crafting the form. That is the accepted finding #6 class, and this would narrow it. The note stays one string
  in the same field, so the freeze holds. Add an acceptance step: two phones, two non-blank notes, the host sees both.
- **If you can't deploy before the reminder.** The host copies every note from the host page now. The reminder asks families
  to "repeat every allergy in your note if you change your answer".

## MINOR

### m1. A blank-name answer from another parent is shown to the host as "answered by" the first parent (introduced in d2e94aa)
- [Certain] Marta answers Ona "coming". Jordi, from another phone and without typing a name, answers "not coming". The host
  sees "Ona · answered by Marta · Not coming". Marta never said that. Before d2e94aa the name was dropped. Now it is kept and
  attached to someone else's answer. A family also has no way to remove a name it once typed.
- Where: `lib/party-logic.ts:218` (`parent: a.parent ?? existing?.parent`).
- Repro: privacy-probe.mjs Q2: `FAIL a blank-name answer from another parent is not shown as "answered by" the first parent (… Ona answered by Marta Not coming …)`. CONFIRMED.
- Fix: keep the stored parent name only when the answer comes from the owner phone (valid signed cookie for that child).
  Otherwise store the new value, absent if blank. Same field, so no storage change.

### m2. Two answers for the same child at the same moment lose the note (race)
- [Certain] for simultaneous requests: 12/12 and then 10/12 notes lost when "note" and "blank" answers for the same child
  were sent in parallel. [Certain] The same pair sent one after the other keeps the note (`ok same pair one after the other keeps the note`).
  [Likely] This is rare in practice (two parents must press Send within about 100 ms of each other).
- Where: `app/api/party/[id]/answer/route.ts:33` takes `existing` from the party loaded at the start of the request. `answer()`
  then writes the whole document (`lib/party.ts:148-149`). Read-modify-write with no check.
- Repro: privacy-probe.mjs `FAIL simultaneous note + blank answer keeps the note (12/12 notes lost)`. CONFIRMED (local file store; Blobs timing differs).
- Fix: re-read `partyans:<id>:<guest>` right before writing and merge against that copy, or write with an
  ETag / only-if-unchanged option (Netlify Blobs supports conditional writes) and retry once. No change to the stored shape.

### m3. The cookie signature is now guarded only by a unit test, not by any acceptance test
- [Certain] With the page's signature check removed (`mine = cookie.split('.')[0]`), all **28** `@party|@events` acceptance tests
  still pass. 0d72b38 made the note and name never render, which is good, but the "posing as <gid>" step in
  `tests/steps/party.steps.ts` no longer proves that signing works. What an unsigned or forged cookie now gets
  (status, food, siblings, adults pre-filled and the "Remove my note" box) is not tested anywhere.
  `tests/unit/party-guest.test.ts` does fail when `guestFromCookie` accepts a bare id (run, see Q6).
- Fix: add an acceptance check that a bare-id cookie and a forged cookie do NOT show `party-note-clear` and do NOT pre-fill `adults`.

### m4. A stale signed cookie keeps showing that family's later adults count
- [Certain] A phone that answered for Abril once (which overwrites, the accepted #6) keeps a signed cookie. When the real family
  answers later with 3 adults, that phone's form is pre-filled with `3`. Per-family adult counts are not shown anywhere else on
  the public page. Note and parent name are not shown (`ok stale cookie: no note / parent name`). Low sensitivity.
- Where: `app/[lang]/party/[id]/page.tsx:45,151`. Repro: privacy-probe.mjs "stale signed cookie" section. CONFIRMED.
- Fix: pre-fill only when the cookie's guest answered last (store nothing new: compare the cookie's own timestamp, put in the
  signed value, with `answeredMs`), or do not pre-fill `adults`.

### m5. JPEG cleaner: allowed blocks are kept whole, whatever follows their name
- [Certain] APP0 `JFIF\0…`, APP2 `ICC_PROFILE\0…` and APP14 `Adobe…` are kept byte for byte. The allowlist checks only the
  first bytes. In the probe, text appended inside APP0 and APP14 survives, and so does a device-model string inside an ICC profile.
  [Likely] Phones do not put GPS there. ICC profiles can name the camera or phone model (`dmdd`), which is camera data, not location.
- Where: `lib/image-clean.ts:24-30`. Repro: jpeg.probe.ts lines `APP0 JFIF with trailing bytes … GPS-LEAK survives=true`,
  `APP14 Adobe … GPS-LEAK survives=true`, `APP2 ICC_PROFILE … iPhone survives=true`. CONFIRMED (synthetic files).
- Fix: rewrite APP0 as a fixed 16-byte JFIF block with no thumbnail, cut APP14 to its fixed 12-byte body, and either keep ICC as is
  (accept the model name) or drop ICC when it is sRGB.

### m6. Photos under 1 MB come out sideways (EXIF orientation dropped) [pre-existing, not from this range]
- [Certain] A portrait photo stored landscape with Orientation=6 shows 240×320 before cleaning and 320×240 after. The pixels are
  identical (checked with PIL). Only the orientation flag is lost. The browser shrinks (and so straightens) only files over 1 MB or
  of a non-listed type (`components/ImagePicker.tsx:7,43`). Smaller JPEGs, or any upload without JavaScript, reach
  `cleanJpeg` raw and lose the flag.
- Repro: `make-restart-jpegs.py` + rst.probe.ts + decode-in-browser.mjs: `rst-baseline.jpg: 240x320` vs `clean-rst-baseline.jpg: 320x240`. CONFIRMED.
- Fix: always draw the picture through the canvas on the phone before upload (not only over 1 MB). On the server, either refuse
  Orientation≠1 with a clear message, or keep a minimal APP1 holding only the Orientation tag (built fresh, never copied).

### m7. Test gaps in the cleaner and test-hook fixes (code is right, tests would not catch a regression)
- [Certain] `tests/unit/image.test.ts:69` "keeps every scan of a progressive picture **with restart markers**": the fixture has
  **no** restart markers (markers counted: `d8,e0,fe,db×2,c2,c4×10,da×10,d9`), and the test passes on the old cleaner. Only
  the "hidden extra pictures" test fails without 8d32158. My restart-marker files (baseline: 299 RST markers; progressive:
  6 DRI, 10 scans) clean correctly and decode to the same pixels, so the walker works. It is just not proven by the suite.
- [Certain] Reverting `lib/server-context.ts` (the `kiddu_now` clock cookie, the hook that can make a live party look expired and
  get it deleted by `getParty`) or `pipeline/run.ts` to the raw `KIDDU_TEST_HOOKS === '1'` check leaves all 101 unit tests green.
  Only the `siteConfig` path is tested.
- [Certain] Removing the `keepEarlier` call from the answer route leaves all unit tests green (the unit tests only call the
  helper). The acceptance test does catch it (see Q6).
- Fix: add the restart-marker JPEG from `make-restart-jpegs.py` as a fixture. Add a unit test that calls `now()` with a
  `kiddu_now` cookie and `NETLIFY=true` and expects the real clock. Add one for the pipeline `now`.

---

## Answers to the seven questions

### 1. Can someone with only the link learn another family's note or parent name? **No** [Certain for every path below]
`privacy-probe.mjs`, Q1: **31/31 checks without a leak** (body, headers and Location searched for the note and the parent name):
plain page; `?g=`; `?g=&ok=yes`; `?g=&err=food`; cookie = bare guest id; forged signature; a valid signed cookie from another
party; another party's signature on this child's id; a blank answer (redirect, thanks page, next visit); a "no" answer then the
page; "new child" typed as `pau`, ` PAU `, `Pau  ` (all matched the existing Pau, nothing shown) and `Pàu` / `Pau`+combining accent
(new guests, no match); ICS; image route; ask (redirect, thanks, empty-question error); answer error redirects (bad status, bad
food); host page without a key; with a wrong key cookie; `/k/<wrong>`; host action without a key; home page with a guest cookie;
page in ca and es. In the code, `note` and `parent` are rendered only by `components/HostPanel.tsx:62-63`, which is reached only via
`canManage` (host key hash or admin). [Certain] An attacker who answers does get the "Remove my note" box for that child. That is
the accepted overwrite class (#6), and M1's fix narrows it.

Out of range, noted [Certain]: the Q&A help text says "Only the host sees your question" (`lib/i18n.ts:114`), but once the host
answers, the question text is public (that matches feature 19). A family that writes an allergy into a question makes it public
when it is answered. Fix: say "Your question is shown to everyone with the answer" in the help text.

### 2. Can stored data be lost or silently changed by ordinary use? **Yes**: M1 (note replaced), m1 (wrong "answered by"), m2 (race)
[Certain] Sequential blank re-answers keep the note (acceptance test + probe). "Remove my note" from the own phone removes it
(probe `ok`). Deliberate tampering (anyone overwriting status/food, or posting `clearNote=1`) is the accepted #6 and is no worse:
before d2e94aa a blank answer already wiped the note.

### 3. JPEG cleaner [Certain for the files tested]
Dropped: APP1 EXIF after the scan, COM after the scan, data after EOI, a second SOI+EXIF after EOI, APP2 MPF, APP0 JFXX, APP13
IPTC, APP11 C2PA. Handled: fill bytes, restart markers (baseline and progressive with DRI between scans), 10-scan progressive.
Every cleaned output decodes in Chromium with the same size and pixel hash as the original (`decode-in-browser.mjs`).
Real-phone caveats: m5, m6. Also [Likely] a truncated JPEG with no EOI is now **rejected** (`lib/image-clean.ts:52`), where the old
cleaner accepted it. That is acceptable (the host sees "image" error), but it is a behaviour change. There are no real phone photos
in `tests/fixtures/images`: all fixtures are synthetic, so "real phone photos" is [Likely], not [Certain].

### 4. Can test hooks still be turned on where real data lives? **No** [Certain by code reading, Likely for Netlify's runtime env]
`lib/store.ts:86-89` uses Blobs only when `KIDDU_BLOBS_SITE_ID`+token, `NETLIFY_BLOBS_CONTEXT` or `AWS_LAMBDA_FUNCTION_NAME` is set.
Each of these makes `testHooksOn()` false (`lib/test-hooks.ts:8`). All three callers (`config.ts`, `server-context.ts`,
`pipeline/run.ts`) go through it, and grep finds no other read of `KIDDU_TEST_HOOKS`, `KIDDU_NOW`, `kiddu_now` or
`KIDDU_SITE_OVERRIDES`. Gap in tests: m7.

### 5. Did any commit change how parties are stored? **No** [Certain]
`lib/party.ts` and `applyAnswer` are untouched in the range. `keepEarlier` turns an empty note into `undefined` (`|| undefined`),
so no `""` is ever written. After the full probe run, the local store holds 0 files with `"note":""` or `"parent":""`.
`tests/unit/live-party.test.ts` passes unchanged in the gate. What changed is meaning, not shape: the parent name and note now
carry over between answers (M1, m1). The guest cookie value format changed (`id.signature`). Cookies are not storage, and old
bare-id cookies are still read for the "changed since you answered" banner (`page.tsx:42,55`).

### 6. Does each fix have a test that fails without it? (all run locally, tree restored after each)
| Fix | What I reverted | Test run | Result |
|---|---|---|---|
| 404979c signing | `guestFromCookie` accepts a bare id | `tests/unit/party-guest.test.ts` | **fails** (1/6) ✔ |
| 404979c signing | page ignores the signature | all `@party\|@events` Playwright | **28/28 pass**: not guarded end to end (m3) |
| 8d32158 cleaner | `lib/image-clean.ts` from 0a2643f | `tests/unit/image.test.ts` | **fails** (1/9: extras test). Progressive test passes on old code (m7) |
| 9735895 hooks | `config.ts` raw check | `tests/unit/test-hooks.test.ts` | **fails** (4/6) ✔ |
| 9735895 hooks | `server-context.ts` raw check | all unit | **101/101 pass**: not guarded (m7) |
| 9735895 hooks | `pipeline/run.ts` from 0a2643f | all unit | **101/101 pass**: not guarded (m7) |
| d2e94aa keep | answer route from 404979c (no `keepEarlier`) | all unit / Playwright "Allergies and notes…" | unit 101/101 pass; Playwright **fails** ("after blank answers from other phones") ✔ |
| 0d72b38 no render | page.tsx + i18n.ts from d2e94aa | Playwright "Allergies and notes…" + "…see that the time changed" | **both fail** ("after sending, blank answer from another phone"; "cookie from before signing") ✔ |
| 0d72b38 ask full | ask route from d2e94aa | `tests/unit/ask-route.test.ts` | **fails** ✔ |

### 7. Anything else
- [Likely] `guestSecret()` falls back to `KIDDU_ADMIN_KEY` (`lib/party-host.ts:36`). Rotating the admin key logs every family out
  of "this phone answered", and if neither variable is set, nobody ever sees "Remove my note". [Guessing] Production probably has the
  admin key set. I did not and must not check. Fix: set a separate `KIDDU_GUEST_SECRET`.
- The out-of-range Q&A help text, under Q1.

## Checked and found fine
- [Certain] Signature: HMAC-SHA256 over `kiddu-guest-v1:<party>:<guest>`, constant-time compare, length checked, bound to the party.
- [Certain] The thanks message shows only the child's first name (already public in the list).
- [Certain] The ICS feed, the image route and link-preview metadata hold no note or parent name.
- [Certain] The host page and every host action return 404 without the key or with a wrong one.
- [Certain] "New child" name matching is the same in `answerTarget` and `answer()` (both lower-case, both NFC via `cleanName`). The
  note carried over always belongs to the child actually written.
- [Certain] The ask-route "full" message (0d72b38) works and is tested.
- [Certain] The legacy bare-id cookie still gets the "changed since you answered" banner, and nothing private.

## How this was run
`npm ci`, `npm run gate` on 0d72b38. Probes: `npx vitest run -c docs/reviews/probes/vitest.probes.config.ts`,
`python3 -I docs/reviews/probes/make-restart-jpegs.py` (then the vitest command again for rst.probe),
`node docs/reviews/probes/decode-in-browser.mjs`, and `npm run build` then
`KIDDU_STORE_DIR=<tmp> KIDDU_ADMIN_KEY=<any> npx next start -p 3200` with `node docs/reviews/probes/privacy-probe.mjs`
(it refuses any host but localhost). No app code, test, feature or config file was changed. Revert experiments were done in the
working tree and undone (`git status` clean before commit).
