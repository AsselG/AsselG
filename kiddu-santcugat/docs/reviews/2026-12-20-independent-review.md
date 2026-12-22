# Independent review: Kiddu Sant Cugat, features 18–20 and the fixes after them

- Date: 2026-12-20
- Reviewer: a fresh session that did not build this code
- Scope: `git log 9681952~1..0a2643f -- kiddu-santcugat` (14 commits: features 18, 19, 20, daily cleanup, storage of class members, playdate answers and friendships, admin key, accessibility, plurals, party freeze)
- Branch reviewed: `claude/mobile-app-kids-activities-be9j8l` at `0a2643f`
- Gate on that commit: `npm ci && npm run gate` passed. Typecheck clean, 85 unit tests, 115 Playwright tests (features + UX). `tests/unit/live-party.test.ts` passes.

## Update 2026-12-22: read this first

**Finding 1 is still open in the build branch at `d2e94aa`, which the build session reports as live.** Signing the cookie
(404979c, and this reviewer's own 9594330) stopped copied ids, but anyone can get a *valid* signature by answering.
Both fixes also keep the family's note when a blank answer arrives. Together: pick Pau, send a blank answer, and the
page shows Pau's note and the parent's name. No cookie editing is needed, so this is easier than the original leak,
and a curious or mistaken parent can hit it by accident. The reviewer proposed the "keep the note" half and missed this.

Reproduced with curl on `d2e94aa`: `party-note">Severe nut allergy` and `value="Anna"`. After the fix: empty.

Fixes on `claude/independent-review-2026-12-20`, on top of `d2e94aa`. **None is deployed or independently reviewed.**

| Finding | Status on this branch |
|---|---|
| 1 note leak | Fixed. The public page never shows a stored note or parent name, whatever the cookie. The form says an earlier note is kept |
| New: families who answered before 404979c no longer saw "the time changed" (feature 19) | Fixed. That banner accepts the old cookie, because it shows nothing private |
| 2 photo metadata | JPEG fixed by the builder (8d32158, read and tested here). WebP now also keeps only known blocks. `scripts/smoke-party.mjs` now checks the live picture for hidden data |
| 3 old classes and playdates empty | Fixed: moved on first read. Families who left or were deleted stay out; newer answers win |
| 5 test hooks | Fixed by the builder (9735895, read here). Previews sharing the live data store is **open**: a Netlify setting for the owner |
| 7 question silently dropped | Fixed: the family is told it was not sent |
| 10, 12 missing tests | Added for ece448d and for old-shape classes and plans |
| 4, 6, 8, 9, 11 | **Open.** 4 and 6 need the owner's decision; 8, 9 and 11 can wait until after the party |

Also open, not fixed here:
- Anyone with the link can still replace or remove a family's allergy note (part of 6). **The host should confirm allergies directly with families before the party.**
- A picture under 1 MB that relies on its EXIF rotation may show sideways, because the server removes EXIF and the phone only redraws bigger files. PLAUSIBLE, not reproduced.
- If a class organiser left, or a plan was cancelled, while old answers were invisible (19 Dec until this fix), those answers are gone from the store and cannot be brought back by this fix.

Checks: typecheck, 108 unit and 115 Playwright tests pass. Each new regression test was seen failing without its fix. Feature files, config, party storage and
`live-party.test.ts` are unchanged from the build branch. Commits 9a3c178, 9594330 and 9dc6d00 carry the build session's
link in their `Claude-Session` line by mistake; this review session wrote them.

The rest of this file is the review as written on 2026-12-20.

## Verdict on the live party

The live party (15 Jan 2027) is **not at risk of being lost or deleted early by the current code**, with one condition. Answers are stored one per family, so families answering at the same time do not overwrite each other. Expiry falls on 30 Jan, as promised. The daily cleanup only deletes a party past that date or keys whose party document is gone. Old host links and cookies still work against the stored shape. The condition is that `KIDDU_TEST_HOOKS` must not be set on production: with it set, a single GET with a cookie deletes the party (finding 5).

The party is **not safe for privacy**. Any family with the invitation link can read any other family's private note, which is where allergies go. Doing so takes one cookie, and the guest id it needs is printed in the public page's own drop-down (finding 1, reproduced). That is happening on the live party now. Anyone with the link can also change or wipe any family's answer, including the note (finding 6). Uploaded JPEGs can still carry GPS data when it sits after the main picture, as happens with Android Ultra HDR and motion photos (finding 2, reproduced on a synthetic file). Finding 1 needs a decision this week. It can be fixed without changing how parties are stored, so the freeze does not block it (see its fix).

## Findings, most severe first

### 1. Blocker · CONFIRMED: any family with the link can read another family's private note (allergies)

- **Where:** `app/[lang]/party/[id]/page.tsx:39-42`; cookie set in `app/api/party/[id]/answer/route.ts:35`
- **What goes wrong:** The page treats the visitor as the family that answered for child X when the cookie `kiddu_party_<partyId>` equals X's guest id. It then fills the form with that family's parent name, food and **private note**. The cookie holds nothing secret: it is the plain guest id. Every guest id is printed in the public `<select name="guest">` (`<option value="FkKra85J">Pau</option>`). Anyone with the invitation (the whole class WhatsApp group) can set that cookie in their browser and read every family's note. This breaks feature 18 "Allergies and notes are only for the host" and the page's own promise. A note about allergies is health data about a child.
- **Evidence (local server, test store):**
  ```
  # host creates a party; family answers for Pau with note "Severe nut allergy, EpiPen in bag"
  curl -s $B/en/party/$ID | grep -c EpiPen                      → 0   (fresh visitor)
  curl -s -b "kiddu_party_$ID=FkKra85J" $B/en/party/$ID         → data-testid="party-note">Severe nut allergy, EpiPen in bag
                                                                 → name="parent" value="Anna"
  ```
  The step for this scenario (`tests/steps/party.steps.ts:175`) only checks a visitor with **no** cookie. That is why the gate is green.
- **Fix (no storage change, so allowed under the freeze):** the immediate fix is to stop rendering `own.note` (and `own.parent`) back into the public form. To keep the note when a family changes an answer, leave the stored note alone when the note field is submitted empty and offer an explicit "remove my note" choice. The better fix is to make the guest cookie unguessable: an HMAC of `partyId:guestId` with a server secret. Pre-fill only when the HMAC checks out. Families who answered before the change simply lose the pre-fill. Add a step to the scenario: "a parent who knows another child's id still does not see the note".

- **Status: SUPERSEDED. Do not deploy or merge 9594330.** The build session had already shipped its own fix, 404979c (cookie signed with prefix `kiddu-guest-v1`, `lib/party-host.ts`). It then closed two gaps this commit exposed in d2e94aa: a blank parent name from another phone, and a listed child typed again as a new child. Both commits are on `claude/mobile-app-kids-activities-be9j8l`; the build session reports them as live, which this reviewer could not check. The cookie formats differ, so deploying 9594330 would drop the pre-fill for families who answered since 404979c. **404979c..d2e94aa has not been independently reviewed yet:** it needs a fresh session. The notes below describe 9594330, kept only for reference.
- 9594330 (reference only):
  - The answer cookie is now `<guestId>.<HMAC>`, signed with a key derived from `KIDDU_ADMIN_KEY` (`lib/guest-cookie.ts`). The form is filled back, private note included, only for a cookie the server signed.
  - From any other phone, an answer with an empty note or name keeps what the family wrote.
  - Party storage is unchanged and `live-party.test.ts` passes unchanged.
  - The step "the party page does not show" now also tries a visitor with every guest id copied into the cookie. That visitor re-answers for each child with an empty note, and the next step checks the host still sees the note. Against the old code it failed with "note shown with the cookie of guest …". With the keep-the-note part switched off, the host step failed.
  - Gate: 88 unit, 115 acceptance.
  - Effect on families who answered before the fix: their form is no longer pre-filled until they answer again. A blank re-answer keeps their note. The "details changed" banner still works for them.
  - Because the reviewer wrote this fix, it needs its own fresh review before deploy.

### 2. Major · CONFIRMED (synthetic file): GPS and camera data survive in JPEGs when it sits after the main picture

- **Where:** `lib/image-clean.ts:29` (`start of scan: the rest is picture data`) and `:33` (a blocklist of APP1, APP13 and COM only)
- **What goes wrong:** At the first SOS marker the cleaner keeps **every byte to the end of the file**. Data after the main picture is kept unchanged. Phones put data there:
  - Android "Ultra HDR" and iPhone images carry a second embedded JPEG (MPF) with its own EXIF.
  - Pixel and Samsung "motion photos" append a video with a location atom.

  The blocklist also keeps APP2 (MPF), APP11 (JUMBF/C2PA content credentials, which can hold location and identity) and other APPn segments. Feature 20 promises "location and camera data are removed before anyone can see them".
- **Evidence:** `npx tsx` script using `cleanImage` and the repo's fixture `photo-with-gps.jpg`:
  ```
  cleaned fixture still has Exif: false                                  (the tested case works)
  appended secondary JPEG -> cleaned still has Exif: true len 11014 / 11172
  appended video location -> true   ("+41.4720+002.0840/" survives)
  ```
  The acceptance step (`tests/steps/image.steps.ts:43`) only uses a fixture without trailing data.
- **Fix:** use an allowlist and cut the file at the end of the main picture. Walk the entropy-coded data after SOS until the EOI marker `FFD9` (skipping `FF00` and RST markers), and drop everything after it. Keep only APP0 JFIF, APP2 `ICC_PROFILE`, APP14 Adobe, DQT, DHT, SOFn, DRI and SOS. In WebP, drop unknown chunks and anything past the RIFF size. Add fixtures with appended data. **Owner action:** download the live party's picture (read-only) and check for bytes after the first `FFD9`, or for `Exif` past it. If any are there, re-upload a clean copy through the host page.

### 3. Major · CONFIRMED (code) / PLAUSIBLE (production impact): class groups and playdates stored before 19 Dec read back with nobody in them

- **Where:** `lib/social.ts:99` (`{ ...g, members: <from gmember:* keys> }`) and `lib/social.ts:225` (`{ ...doc, rsvps: <from rsvp:* keys> }`), introduced by 6efd7e8
- **What goes wrong:** Before 6efd7e8, members were stored inside `group:<id>` and answers inside `plan:<id>`. The new readers replace those arrays with lists built from the new per-member and per-answer keys, which are empty for old data. There is no migration on read; profiles got one in 20e6bc8, groups and plans did not. Every class group and playdate created before the deploy shows no members and no answers. The next `savePlanDoc` removes the old answers for good, and so does cancelling or the organiser leaving. Whether production holds such data depends on whether the social features were used before 19 Dec 12:49 UTC.
- **Evidence:** a throwaway Vitest test wrote an old-shape group with 2 members and a plan with 2 answers. It printed `members 0 rsvps 0` and failed with `expected [] to have a length of 2 but got +0`.
- **Fix:** migrate on read the same way `profileById` does. If `doc.members` or `doc.rsvps` exists, write each entry to its own key (`since` = index order), then rewrite the document without the array. Add the test above. This is social code, not party code, so the freeze does not apply.

### 4. Major · process, PLAUSIBLE: features 18–20 contradict feature 08 and CLAUDE.md, and the feature files came from the builder

- **Where:** `features/08_languages_and_privacy.feature:24-25` ("No child data: no form on the site asks for a child's name, photo or school"); CLAUDE.md Rules ("No child data"); `features/18_*.feature`, `19_*`, `20_*`
- **What goes wrong:** Feature 18 asks for children's first names (invited children, siblings, the birthday child) and an allergy note. Feature 20 invites "a photo". All of this is stored for up to 14 days after the party and shown publicly to everyone with the link (names, who is coming, siblings' names and food). CLAUDE.md rule 1 says to stop and raise it when a scenario looks wrong, and this conflict was not raised. In git, every feature file in scope and every new `config/site.yaml` value (`parties.*`) was committed by the builder, in the same commit as the code that makes it pass (9681952, 2f9faff, 2f7b564). I cannot tell from git whether Assel wrote them. Feature 18 is also inconsistent with itself: "The host sets up the party **without an account**" starts with "Given the host is **logged in to the admin area**".
- **Fix:** the owner confirms in writing that 18/19/20 and the `parties.*` values are theirs, and decides how they sit with 08. Either amend 08, for example "no child data beyond first names on private events, deleted N days after", or narrow 18–20. Show a short notice on the invitation saying who sees what.

### 5. Major · PLAUSIBLE: the live party's safety rests on two production settings nothing checks

- **Where:** `lib/server-context.ts:11` (the `kiddu_now` cookie sets the clock when `KIDDU_TEST_HOOKS=1`), `lib/config.ts:37` (`KIDDU_SITE_OVERRIDES` under the same flag), `lib/party.ts:48` (a **GET** deletes an expired party), `lib/store.ts:54-55` (`getStore({ name: 'kiddu' })`)
- **What goes wrong:**
  - (a) If `KIDDU_TEST_HOOKS=1` is ever set in a production context, any visitor can send `kiddu_now=2027-02-01T00:00` and open the invitation, and the party with all its answers is deleted on the spot. `KIDDU_SITE_OVERRIDES` could also shorten `delete_days_after_party`.
  - (b) `getStore({ name })` is a site-wide store. It is shared by production, deploy previews and branch deploys. Any preview of an unreviewed branch reads and writes the live party's keys.

  I did not check the Netlify settings (not allowed).
- **Fix:** ignore the test hooks whenever `process.env.CONTEXT === 'production'` (or whenever not in a local or CI build). Have reads only hide an expired party and leave deleting to the daily cleanup. Turn off deploy previews and branch deploys until 30 Jan, or use `getDeployStore` or a separate store name outside production. The owner should confirm `KIDDU_TEST_HOOKS` is unset for every Netlify context.

### 6. Minor (design) · CONFIRMED (code): anyone with the link can change, erase or flood answers and questions

- **Where:** `lib/party.ts` `answer()`, `ask()`; `app/api/party/[id]/answer/route.ts`
- **What goes wrong:**
  - Any visitor can submit for any child. Answers have no owner, so one person can mark every child "not coming" or wipe a note: a new answer replaces the old one completely, note included.
  - "Not on the list" adds public children up to `MAX_GUESTS` (60). Once 60 is reached, real new children get "child" errors.
  - 100 questions fill `MAX_QUESTIONS`.

  "The link is the key" is the accepted model, but the owner should know that a single bad actor in the class group can change the host's food totals. There is no rate limit.
- **Fix:** when an answer for a child already answered comes from a different device, keep the answer but show the host who changed it and when (or keep the previous answer). Rate-limit per IP. Owner decision.

### 7. Minor · CONFIRMED (code): a question is silently dropped when the party has 100 questions

- **Where:** `app/api/party/[id]/ask/route.ts:17` ignores the `false` that `ask()` returns
- **What goes wrong:** the family sees "Your question was sent" but nothing is stored.
- **Fix:** if `ask()` returns false, redirect with `qerr`.

### 8. Minor · PLAUSIBLE: the daily cleanup does everything in one HTTP request and will time out as data grows

- **Where:** `lib/cleanup.ts`, `netlify/functions/cleanup.mjs`
- **What goes wrong:** Each key is checked one after another, and each store `get` costs two round trips (`getMetadata` + `get`). Party, plan, orphan and counter passes all run inside one request to `/api/cleanup`, which has the synchronous function time limit. When it times out, the later passes (orphan sweep, counters) never run. The partial deletes are safe today, because the party document is deleted last and orphans are swept on the next run that finishes, but no run would finish.
- **Fix:** process in batches with a time budget, return how far it got, and run the passes in rotating order. Log counts.

### 9. Minor · process, CONFIRMED: limits hard-coded instead of in `config/*.yaml` (CLAUDE.md rule 3)

- **Where:** `lib/party-logic.ts`: `MAX_GUESTS = 60`, `MAX_QUESTIONS = 100`, `MAX_UPDATES = 30`, `MAX_SIBLINGS = 3`; adults capped at 4; changes kept 20 (`lib/party.ts`); text lengths
- **Fix:** move them to `parties.*` in `config/site.yaml` after the freeze, with owner approval of the values.

### 10. Minor · process, CONFIRMED: one bug fix has no test that failed before it; party code changed after the party went live

- **What goes wrong:**
  - ece448d ("answers keep their order in the same millisecond") added no test. It relies on an existing test that failed only now and then.
  - 63467b9 and 096bc98 (20 Dec) changed `components/HostPanel.tsx` and `app/[lang]/party/[id]/page.tsx`. The live party had existed since 2026-12-19T21:10, and these changes landed before the freeze was written. They only touch markup and plurals. I saw no storage effect and the live-party test passes, but they were not covered by the smoke script at the time.
- **What was checked:**
  - Reverting the 20e6bc8 fix and running its tests: 2 fail, as they should.
  - Reverting the 6efd7e8 fix: 5 fail, as they should.

### 11. Minor · CONFIRMED (code): the daily cap on new events is not exact

- **Where:** `lib/party.ts:76-79`
- **What goes wrong:** the counter is a read-modify-write, so parallel creates can pass `max_new_per_day`. It is only a brake, so the impact is small.

### 12. Minor · test coverage gaps (CONFIRMED by reading)

- The note-privacy step only uses a visitor without any cookie (see 1).
- The image metadata step uses one fixture with no trailing data (see 2).
- "The image can no longer be opened" passes because the party is gone. It does not check that `partyimg:<id>` was deleted.
- `FileKV.list` only returns `.json` keys, so the cleanup's `partyimg:` orphan sweep never sees an image in tests. In production, Blobs does list them.
- No test reads old-shape groups or plans (see 3).
- No test covers concurrent host edits. Host actions (add or remove guest, post update, set image) each load the party and save the whole document. Two of the host's own devices acting at the same moment lose one change. Families never write the party document, so answers are safe.

## Checked and found fine

- Host key: 18 random bytes, only its SHA-256 stored, compared with `timingSafeEqual`. The host link (`/k/<key>`) redirects at once, so the key does not leak via Referer. Host pages are `noindex` and return 404 without the key or the editor cookie (also checked by `scripts/smoke-party.mjs`).
- Cookies: `httpOnly`, `SameSite=Lax`, `Secure` on https. Host actions are POST-only, so Lax blocks cross-site forgery. `netlify.app` is on the public suffix list, so other Netlify sites count as cross-site.
- Admin: the cookie is an HMAC of the key, and the key is no longer in the class-group link (cbe04a2). `/api/cleanup` returns 404 without the bearer key or the editor cookie.
- Image serving: the type comes from the file's magic bytes (JPEG, PNG, WebP only; no SVG). Responses carry `nosniff`, `CSP default-src 'none'` and `private` caching. The picture id changes on replace. The PNG cleaner uses an allowlist and drops data after IEND.
- Calendar file: text is escaped, the file name is reduced to `[a-z0-9-]`, and the times match the live party's shape.
- Expiry: `partyExpired` counts more than 14 whole days, so the live party is kept through 29 Jan and deleted from 30 Jan (also in `live-party.test.ts`). The cleanup's id parsing and key prefixes do not collide (`party:` vs `partyans:`/`partyq:`/`partyimg:`/`partynew:`). Ids are base64url, so they contain no `:`.
- Party answers: one document per family. A read of the live shape (`invited` list, answers with and without `parent`) merges correctly, and new answers still work (live-party test).
- `deleteParty` deletes answers and questions first and the party document last, so a half-finished delete leaves an expired party that is deleted again later, never a live party without answers.
- The Netlify Blobs `get` hang on missing keys is fixed through `getMetadata` (6bec05a).
- Friendships and requests (20e6bc8) and new-shape members and answers (6efd7e8): concurrency tests are real and fail without the fix.
- Phone UX: the gate's `tests/ux/phone.spec.ts` passes (320 px width, target sizes, axe in light and dark mode). I found no phone failure that breaks a flow.

## How this was checked

- Ran `npm ci && npm run gate` (green).
- Ran `next start` locally against a scratch file store with test settings and used curl to reproduce finding 1.
- Ran a `tsx` script against `lib/image-clean.ts` for finding 2.
- Wrote throwaway Vitest tests for finding 3, and reverted fixes locally for finding 10. All of these were removed afterwards.
- No request was made to the production site. Nothing was deployed and nothing was written to Netlify.
