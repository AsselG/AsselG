# Independent review: 908d978, c90df60, 764e011 and the builder's range 0a2643f..d2e94aa

**908d978: YES, safe to deploy on its own, and better deployed soon: it closes the leak that is in d2e94aa, and 6,144 requests made as a stranger found no note, parent name or unanswered question.** It does not remove one separate risk that d2e94aa also has: if the admin key is short or guessable, it can be worked out from a guest cookie (finding 1). Check that key at the same time.

**If it is already live, keep it: no rollback.** During this review the build session reported deploying it as 0d72b38. That commit differs from 908d978 only by one review document. Rolling back to d2e94aa would reopen the known leak.

| Commit | Verdict | Why |
|---|---|---|
| 908d978 | **Yes** | No leak found; party storage, host links and stored answers unchanged. Fix findings 2 and 5 next; they should not delay it |
| c90df60 | **Yes, not urgent** | Every readable picture tested kept identical pixels. Two small gaps (findings 6 and 7) |
| 764e011 | **No, not yet** | The first read rewrites old documents and can undo a cancellation, a leave or a deletion made at the same moment (finding 3). It is not party code, so nothing for the party waits on it. The build session says production has no `group:` or `plan:` keys (not checked here); if so, it is not needed and can be dropped |

- Date: 2026-12-22. Reviewer: a fresh session that wrote none of this code.
- What is really live was **not** checked.
- CONFIRMED = reproduced locally. PLAUSIBLE = reasoned only.

## For the owner to do (no code)

1. Check that `KIDDU_ADMIN_KEY` in Netlify is long and random (32+ generated characters). If not, replace it.
2. Set `KIDDU_GUEST_SECRET` to a different long random value. Both changes need a redeploy. Families lose the form pre-fill until they answer again; with 908d978 the "details changed" banner still works for them.
3. Confirm allergies directly with families before the party (findings 2, 4 and 8).

## Findings, most severe first

### 1. Major (blocker if the admin key is guessable) · CONFIRMED with a weak key: a guest cookie lets anyone test guesses of the admin key

- **Where:** `lib/party-host.ts:36-37`. Added by 404979c, so in d2e94aa and in 908d978. Not in the earlier report.
- **What goes wrong:** without `KIDDU_GUEST_SECRET`, the guest cookie is signed directly with `KIDDU_ADMIN_KEY`. Anyone with the invitation gets a signed cookie by answering, and already knows everything else that was signed. They can then test guesses on their own computer, with no limit and no trace. The admin key opens the host page of every party, notes included.
- **Evidence:** local server with the key `kiddu2026`. One cookie gave the key after 32,027 guesses in 119 ms. The admin cookie built from it opened the host page and showed the note. This is **not** practical against a long random key. The real key's strength, and whether `KIDDU_GUEST_SECRET` is set, are unknown to this review.
- **Fix:** the two settings above. Cookies already handed out keep the *old* key testable, so a weak key must be replaced, not only separated. In code: never fall back to the admin key. `docs/ADMIN.md` should say the key must be generated, not chosen.

### 2. Major · CONFIRMED: after a form error the typed allergy note is gone, and the page suggests the host has it

- **Where:** `app/api/party/[id]/answer/route.ts:32`; `app/[lang]/party/[id]/page.tsx:130` (food is not `required`) and `:159` (the new text)
- **What goes wrong:** a family that said "no" changes to "yes", types its first allergy note and forgets the food. The server refuses the answer and the form comes back without the note. Losing the note is older than 908d978. What 908d978 adds is the text beside the empty box: "If you sent a note before, the host still has it. Write here only to replace it." The family chooses the food, leaves the box empty as told, and the host never gets the allergy.
- **Evidence:** followed on a copy of the live party's data shape. Final stored answer: yes, Pizza, no note. A brother or sister without a food choice takes the same error path.
- **Fix:** when there is an error, do not show that text; say "Your answer was not sent. Please write your note again." Also make the food choice required in the browser when "yes" is chosen. Do not put the note in the redirect address.

### 3. Major · CONFIRMED with forced timing: 764e011 can undo a cancellation, a leave or a deletion

- **Where:** `lib/social.ts:103-118`
- **What goes wrong:** the first read of an old class or playdate reads it, copies its entries one by one, then writes the document back. If someone acts between those steps, the older data wins:
  - a cancelled playdate becomes active again, so a family may turn up to it;
  - a playdate deleted with its organiser's profile comes back;
  - a deleted family's first name returns to the answers;
  - a family that left the class is a member again and can see it;
  - a changed answer ("no") goes back to "going".
- **Evidence:** a throwaway test paused the first write and ran the other action. All five cases ended wrong, and stayed wrong on the next read.
- **How likely:** low. It needs an old document and two requests within the same moment. But a large class makes several store calls per member, one after another, so the first read is slow, and that is when the window is open.
- **Fix:** do not write on read. Merge the old entries in memory each time, filtered by `stillIn`, and move them only when someone changes that class or playdate. Or migrate once with a script while nobody is using it.
- **What is right in it:** a stop half-way is safely repeated, eight parallel first reads lose nothing, and families that left or were deleted earlier stay out.

### 4. Major (design, already known) · CONFIRMED: anyone with the link can remove or replace a family's note

- **Where:** `app/api/party/[id]/answer/route.ts:33`
- **What goes wrong:** a request with no cookie and `clearNote=1` deleted another family's stored note. Another request replaced its status, parent name and note. The host is not told. Since d2e94aa a *blank* answer no longer erases a note, which removes the most likely accident.
- **Related:** after answering, the address contains `?g=<child>&ok=yes`. A parent who shares that address sends others a page with that child already chosen and a thank-you for them, so they can answer for the wrong child.
- **Fix (owner decision):** accept `clearNote` only with a valid signed cookie, and show the host when an answer was changed from another phone. A stranger can still get a cookie by answering, so only the second part really protects the note.

### 5. Minor · CONFIRMED: after "Remove my note" the page still says the host has it

- **Where:** `app/[lang]/party/[id]/page.tsx:159`, new in 908d978
- **What goes wrong:** the note really is removed, but the next page shows "If you sent a note before, the host still has it." The family may think the removal failed.
- **Fix:** add a "Your note was removed" message to the thank-you page after that action, and hide the text there. Do not make the text depend on whether a note is stored: that would tell strangers which families have one.

### 6. Minor · CONFIRMED: some hidden data survives, and the smoke check does not see it

- **Where:** `lib/image-clean.ts:27` (JFIF) and `:91` (`ANMF` kept whole); `scripts/picture-check.mjs`
- **What goes wrong:** a small preview picture inside a JPEG's JFIF block survives. So does data placed inside a frame of an animated WebP. `hiddenIn` reported both as clean. Both files were made by hand; phones rarely produce them. The check also has no pattern for comments, IPTC, or appended videos of type `ftypisom` or `ftypqt`.
- **Fix:** cut the JFIF block down to its fixed 14 bytes with a 0×0 preview, and filter the chunks inside `ANMF`.

### 7. Minor · CONFIRMED: some pictures are turned, refused or saved empty

- **Turned sideways (older than this range; the earlier report had it as PLAUSIBLE):** the cleaner removes the rotation tag without turning the pixels, and `components/ImagePicker.tsx:43` only redraws files over 1 MB. In Chromium a 178 KB photo showed as 480×640 before cleaning and 640×480 after. The host's preview looks right; the invitation does not. Fix: redraw every JPEG on the phone, whatever its size.
- **JPEG without its end marker (8d32158, `lib/image-clean.ts:52`):** now refused, although Chromium draws it. Fix: accept it and add the end marker.
- **WebP with size 0 in its header (c90df60, `lib/image-clean.ts:85-98`):** accepted and saved as an empty 12-byte file, so the invitation shows a broken picture with no error. Before c90df60 the cleaner repaired it. Browsers do not draw such a file in the first place, so this is very rare. Fix: refuse the file when no picture block is left.

### 8. Minor · CONFIRMED: two phones answering for the same child at the same moment can lose the note

- **Where:** `app/api/party/[id]/answer/route.ts:33`
- **What goes wrong:** one parent sends a note while the other sends a blank answer. In 45 of 60 simultaneous pairs the note was lost. The two must overlap within a fraction of a second, so it will be rare. Before d2e94aa a blank answer always erased the note.
- **Fix:** after the party. Storing the note apart would change party storage, which the freeze forbids.

### 9. Minor · CONFIRMED: two harmless crashes

- `?err=constructor` or `?err=toString` on an invitation gives error 500 (`app/[lang]/party/[id]/page.tsx:108`). It reveals nothing. Fix: `Object.hasOwn(ERRORS, sp.err)`.
- An admin login with an accented character and the right number of characters gives error 500 (`lib/admin.ts:11`). It tells an attacker the key's length. Fix: compare hashes of both values.

## Checked and found fine

**Attack on 908d978.** A family with a note, a parent name and an unanswered question, and a "no" answer with a note, were set up on a local server.
- 41 different cookie sets: no cookie; bare, forged and quoted cookies; valid cookies from blank "yes" and "no" answers, from spaces and invalid names, and from `guest=new` with a listed name in different capitals; cookies, signatures and host keys from another party; junk host and admin cookies.
- Tried on the English invitation with `?g=`, `ok`, `err`, `asked`, `qerr` and `new`; the plain Catalan and Spanish invitations; the home page; the host, admin and private-key pages; calendar, picture, health and cleanup addresses; error redirects; wrong methods; broken bodies. Pages were also requested as RSC data, with and without prefetch.
- Bodies and headers were searched. **Zero leaks.** The host still saw every note, name and question afterwards.
- **The same script found the known leak on d2e94aa**, so it does detect leaks.
- Link previews contain only title, date, time and place. Invitation and calendar replies are `no-store`.

**The live party on 908d978.**
- An old bare-id cookie still chooses the child and shows the "time changed" banner, with nothing private. A blank re-answer keeps note and name. A family can change its note and, once it has a new cookie, remove it. A family with an old cookie sees "Remove my note" only after answering once more.
- Compared with d2e94aa, only the invitation page, the question route and the texts change in the app. Storage and host code do not.
- The Catalan and Spanish texts are correct and say the same as the English.

**The builder's range.** Signed cookies reject bare, forged and other-party values. Test hooks are ignored wherever real data lives. The JPEG cleaner removed an appended second picture and video.

**Pictures.** 18 JPEG, PNG and WebP files (progressive, grey, CMYK, restart markers, transparent, lossless, animated, odd sizes) kept identical pixels after cleaning (apart from the rotation tag, finding 7). The smoke script, run against a local server, raised no false alarm on four parties with pictures. A chance match inside picture data is possible but very unlikely.

**Are the tests real?** Each fix was reverted alone and its test run:

| Reverted | Result |
|---|---|
| 908d978: note shown again; banner needs a signed cookie again | both scenarios fail, as they should |
| 908d978: parent name shown in the answer form | fails, as it should |
| 908d978: parent name shown in the question form | fails, as it should |
| 908d978: unsent question | fails, as it should |
| 404979c / d2e94aa: signature; keep the note; keep the name | each fails, as it should |
| 8d32158 JPEG; 9735895 test hooks; c90df60 WebP | each fails, as it should |
| 764e011 | 3 of its 4 old-data tests fail. "An answer given since then wins" also passes without the fix, so it proves nothing about it |
| ece448d (answer order) | fails, as it should |

No feature file, config value, milestone setting or UX check changed in 0a2643f..764e011. `live-party.test.ts` is unchanged. No line was removed from any existing test.

**Gate** (typecheck, unit, Playwright): all four commits pass. Unit tests: d2e94aa 100, 908d978 101, c90df60 103, 764e011 108. Playwright: 115 each.

## The earlier report's claims

Its account of the leak, of the old-cookie banner and of finding 4 above holds up. It calls old classes and playdates "Fixed"; finding 3 disagrees. It did not have findings 1, 2, 5 or 8.

## Not checked

- Anything on production: what is deployed, Netlify settings, the real admin key, the live picture. No request was sent there.
- Real Netlify Blobs timing and Netlify's own caching. Local tests used the file store.
- Whether old classes or playdates exist in production.
- Real phone photos (Ultra HDR, motion photos); the test pictures were generated.
- Real iPhones and Android phones.

All test code was throwaway. Only this file was committed.
