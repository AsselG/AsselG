# Assel's review checklist

The reviewer works through every item that the reviewed range touches. For each one it reports what
it ran or read, and the result. **Only Assel changes this file.**

Each item names where the rule comes from:
- **[Rule]** is an item Assel has already written down or decided.
- **[History]** is an item learned from this project's mistakes and proposed by Claude. Assel keeps or
  cuts it.

## A. Families' privacy — BLOCKER if broken, however rare the trigger
1. **Private stays private.** Party notes (allergies), parents' names, the host key and the admin key
   must never reach a public surface. That means:
   - the page HTML;
   - `?g=` and other URL parameters, and redirect URLs;
   - the thanks message and error pages;
   - the ICS calendar feed, image routes and the question route;
   - logs.

   Try forged, unsigned and foreign cookies, other parties' signatures, and blank and non-blank
   re-answers. Try the "new child" path with an existing name (case, spaces, accents). The attack
   test must check **what the attacker's screen shows**, not just that the request went through.
   *[Rule: CLAUDE.md "Only the host sees this"; feature 18 "Allergies and notes are only for the
   host". History: 20–22 Dec note leak.]*
2. **Ids are public.** Anything printed in a page (guest ids, plan ids, profile ids) must never prove
   who someone is. *[History: 20 Dec.]*
3. **No child data, no tracking cookies, no stored visitor location.** Feature 08 says no form asks for
   a child's name, photo or school. Check new forms and fields against it.
   *[Rule: CLAUDE.md Rules; features/08.]*
   - ⚠ **Open conflict Assel must settle:** features 18–20 (written by the builder, not confirmed
     by Assel) ask for a child's name, an allergy note and a photo. Until she decides, the reviewer
     reports any **new** child-data field as MAJOR.
4. **Photos lose their metadata.** No GPS, camera data, EXIF, XMP, MPF, C2PA, or second pictures
   hidden inside the file or after its end, in JPEG, PNG and WebP. Real phone photos must still open.
   *[Rule: feature 20 "Location data is removed from photos".]*
5. **Host and admin areas.** They return 404 without the key, and are not just hidden by a link.
   Keys never appear in URLs that get shared or logged. The host key is stored only as a hash.
   *[Rule: features 16 and 19 "Guests cannot manage the event". History: 19 Dec, admin key in
   `?key=` links.]*

## B. The live party — while a freeze is in CLAUDE.md
6. **Party storage is unchanged.** No new, renamed or removed `party:*`, `partyans:*`, `partyq:*` or
   `partyimg:*` keys or fields, including the difference between `''` and an absent field.
   *[Rule: CLAUDE.md "Party freeze".]*
7. `tests/unit/live-party.test.ts` is unchanged: `git diff <range> -- tests/unit/live-party.test.ts`
   must be empty. *[Rule: CLAUDE.md "Party freeze".]*
8. **Ordinary use loses nothing.** Two parents answering for the same child, answering again, or using
   "Remove my note" never silently erases what a family wrote. Report this separately from deliberate
   tampering. *[Rule: Assel's request "make sure party functionality is not affected", 20 Dec.]*
   - Known and accepted until the party is over: anyone with the link can overwrite another family's
     answer. Don't re-report it unless the range makes it worse.
9. **Deletion promises hold.** A party is deleted 14 days after it happens (config
   `parties.delete_days_after_party`), with its answers, questions and picture. Plans are deleted when
   they expire. *[Rule: feature 18 "Party data does not live forever".]*

## C. How we build (ATDD)
10. `git diff <range> -- features config` is empty, unless the commit is Assel's own. No scenario was
    edited, skipped or weakened. *[Rule: CLAUDE.md ATDD 1.]*
11. **Steps were not weakened.** In `git diff <range> -- tests/steps`, no assertion was removed,
    loosened, or put behind a condition that makes it pass. *[Rule: CLAUDE.md ATDD 1.]*
12. **Every bug fix has a test that failed before the fix.** The reviewer proves it by reverting the fix
    locally and running the test. *[Rule: CLAUDE.md ATDD 5.]*
13. **Behaviour values come from `config/*.yaml`**, not constants in code: limits, days, sizes, caps,
    models. *[Rule: CLAUDE.md ATDD 3.]*
14. **Test hooks** (`kiddu_now` cookie, `KIDDU_SITE_OVERRIDES`, `KIDDU_NOW`) never work on Netlify
    or against the remote Blobs store. *[Rule: CLAUDE.md Project notes. History: 20 Dec round 1,
    finding 5.]*
15. **AI output is never published without schema validation and the editor rules.** Models come from
    `config/site.yaml`, and the gate never calls the real model. *[Rule: CLAUDE.md Rules; features
    07, 11.]*
16. **The gate passes**: `npm run gate` on the subject's last commit, with the numbers reported.
    *[Rule: CLAUDE.md ATDD 2c.]*

## D. Data safety
17. **No lost updates.** Anything two people can write at the same moment is stored one document per
    item (answers, members, replies, friendships). No read-modify-write on a shared document.
    *[History: 19 Dec, answers and members overwritten.]*

## E. Phone experience
18. **Pages work on a 320px phone in Catalan.** No sideways scroll, tap targets at least 44px, text
    links at least 24px, no serious axe problems in light and dark mode. Every new text exists in
    ca, es and en, and counts agree with their noun. *[Rule: Assel's request "great ux/ui experience
    for users", 18 Dec; feature 08 "Choose language".]*

## Add your own
<!-- Assel: add items here, or edit or cut any [History] item above. -->
